using System.Net;
using System.Text;
using System.Text.Json;
using Transit;

namespace Transit.Tests;

/// <summary>server/TransitPreview.cs (model, builder, endpoint) and the gate's ?k= on preview paths.</summary>
public class TransitPreviewTests
{
    static readonly DateTimeOffset Now = new(2026, 12, 20, 12, 0, 0, TimeSpan.Zero);
    const string Img = "http://192.168.0.223:7335/tv/preview/img/1.jpg";

    // ---- model and builder ----------------------------------------------------------------------------------

    [Fact]
    public void Json_has_samsungs_snake_case_names_and_leaves_out_a_missing_subtitle()
    {
        var b = new TransitPreviewBuilder().Section("Continue watching");
        Assert.True(b.Tile("Dune", Img, "{\"a\":\"play\",\"id\":\"1\"}", subtitle: "S1 E2", playable: true));
        Assert.True(b.Tile("Arrival", Img + "?x", "a2", ratio: TransitPreviewRatio.Poster));
        var json = Encoding.UTF8.GetString(b.Build(Now).ToJson());
        using var doc = JsonDocument.Parse(json);
        var root = doc.RootElement;
        Assert.Equal(Now.AddDays(1).ToUnixTimeSeconds(), root.GetProperty("expires").GetInt64());
        var s = root.GetProperty("sections")[0];
        Assert.Equal("Continue watching", s.GetProperty("title").GetString());
        Assert.Equal(0, s.GetProperty("position").GetInt32());
        var t0 = s.GetProperty("tiles")[0];
        Assert.Equal("Dune", t0.GetProperty("title").GetString());
        Assert.Equal("S1 E2", t0.GetProperty("subtitle").GetString());
        Assert.Equal(Img, t0.GetProperty("image_url").GetString());
        Assert.Equal("16by9", t0.GetProperty("image_ratio").GetString());
        Assert.Equal("{\"a\":\"play\",\"id\":\"1\"}", t0.GetProperty("action_data").GetString());
        Assert.True(t0.GetProperty("is_playable").GetBoolean());
        Assert.Equal(0, t0.GetProperty("position").GetInt32());
        var t1 = s.GetProperty("tiles")[1];
        Assert.False(t1.TryGetProperty("subtitle", out _));
        Assert.Equal("2by3", t1.GetProperty("image_ratio").GetString());
        Assert.Equal(1, t1.GetProperty("position").GetInt32());
        Assert.False(t1.GetProperty("is_playable").GetBoolean());
        // round trip
        Assert.Equal("Arrival", TransitPreview.FromJson(Encoding.UTF8.GetBytes(json))!.Sections[0].Tiles[1].Title);
    }

    [Fact]
    public void Builder_caps_at_40_tiles_across_sections_and_refuses_duplicates_and_bad_tiles()
    {
        var b = new TransitPreviewBuilder();
        Assert.Throws<InvalidOperationException>(() => b.Tile("x", Img, "x"));
        b.Section("Empty");
        b.Section("One");
        for (var i = 0; i < 25; i++) Assert.True(b.Tile("t" + i, Img, "one-" + i));
        Assert.False(b.Tile("dup", Img, "one-3"));
        Assert.False(b.Tile(" ", Img, "blank-title"));
        Assert.False(b.Tile("no action", Img, ""));
        Assert.False(b.Tile("relative", "/tv/preview/img/1.jpg", "rel"));
        Assert.False(b.Tile("ftp", "ftp://h/x.jpg", "ftp"));
        Assert.Throws<ArgumentException>(() => b.Tile("ratio", Img, "r", ratio: "21by9"));
        b.Section("Two");
        var added = 0;
        for (var i = 0; i < 30; i++) if (b.Tile("u" + i, Img, "two-" + i)) added++;
        Assert.Equal(15, added);
        Assert.True(b.Full);
        Assert.Equal(TransitPreviewBuilder.MaxTiles, b.Count);
        var p = b.Build(Now);
        Assert.Equal(2, p.Sections.Count); // "Empty" left out, positions renumbered
        Assert.Equal(["One", "Two"], p.Sections.Select(s => s.Title));
        Assert.Equal([0, 1], p.Sections.Select(s => s.Position));
        Assert.Equal(40, p.Sections.Sum(s => s.Tiles.Count));
        Assert.Equal(40, p.Sections.SelectMany(s => s.Tiles).Select(t => t.ActionData).Distinct().Count());
        Assert.Equal(Enumerable.Range(0, 15), p.Sections[1].Tiles.Select(t => t.Position));
    }

    [Fact]
    public void Expires_is_clamped_to_a_week_ahead()
    {
        Assert.Equal(Now.AddDays(7).ToUnixTimeSeconds(), new TransitPreviewBuilder().Build(Now, TimeSpan.FromDays(30)).Expires);
        Assert.Equal(Now.AddMinutes(1).ToUnixTimeSeconds(), new TransitPreviewBuilder().Build(Now, TimeSpan.Zero).Expires);
        Assert.Equal(Now.AddHours(1).ToUnixTimeSeconds(), TransitPreview.Empty(Now).Expires);
        Assert.Empty(TransitPreview.Empty(Now).Sections);
    }

    [Fact]
    public void Action_is_compact_json_with_a_and_id()
    {
        Assert.Equal("{\"a\":\"play\",\"id\":\"abc\"}", TransitPreviewBuilder.Action("play", "abc"));
        Assert.Equal("{\"a\":\"open\"}", TransitPreviewBuilder.Action("open"));
        Assert.Equal("{\"a\":\"play\",\"id\":\"1\",\"t\":\"90\"}", TransitPreviewBuilder.Action("play", "1", ("t", "90"), ("a", "x")));
        Assert.Equal("{\"a\":\"play\",\"id\":\"é \\\"q\\\"\"}", TransitPreviewBuilder.Action("play", "é \"q\""));
        Assert.Throws<ArgumentException>(() => TransitPreviewBuilder.Action(""));
    }

    [Fact]
    public void Ratio_sizes_follow_samsung()
    {
        Assert.Equal((640, 360), TransitPreviewRatio.MaxSize(TransitPreviewRatio.Wide));
        Assert.Equal((444, 250), TransitPreviewRatio.MinSize(TransitPreviewRatio.Wide));
        Assert.Equal((240, 360), TransitPreviewRatio.MaxSize(TransitPreviewRatio.Poster));
        Assert.Equal((480, 360), TransitPreviewRatio.MaxSize(TransitPreviewRatio.Standard));
        Assert.Equal((250, 250), TransitPreviewRatio.MinSize(TransitPreviewRatio.Square));
        Assert.Throws<ArgumentException>(() => TransitPreviewRatio.MaxSize("x"));
    }

    // ---- endpoint and auth ----------------------------------------------------------------------------------

    [Fact]
    public async Task Preview_paths_are_gated_and_take_the_device_key_as_k()
    {
        await using var f = new Fixture();
        f.AddUser("kai", "1234");
        var c = await f.Client();

        Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync("/tv/preview.json")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync("/tv/preview.json?k=wrong")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync("/tv/preview/img/1?k=")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync("/custom/preview")).StatusCode); // MapTransitPreview registers it
        // the rest of /tv stays open; a lookalike path is not a preview path
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync("/tv/manifest.json")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync("/tv/previewish?k=wrong")).StatusCode);

        var r = await c.GetAsync("/tv/preview.json?k=dev-key-123");
        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        Assert.Equal("application/json", r.Content.Headers.ContentType!.MediaType);
        Assert.Equal("no-store", r.Headers.CacheControl!.ToString());
        var tile = (await Json(r)).GetProperty("sections")[0].GetProperty("tiles")[0];
        Assert.Equal("http://localhost/tv/preview/img/1.jpg?k=dev-key-123", tile.GetProperty("image_url").GetString());
        Assert.Equal("{\"a\":\"play\",\"id\":\"1\"}", tile.GetProperty("action_data").GetString());

        var img = await c.GetAsync("/tv/preview/img/1.jpg?k=dev-key-123");
        Assert.Equal("img:device", await img.Content.ReadAsStringAsync());
        // the header, a cookie and a URL-encoded key work too
        Assert.Equal(HttpStatusCode.OK, (await Get(c, "/tv/preview.json", device: "dev-key-123")).StatusCode);
        var login = await c.PostAsync("/api/auth/login", new StringContent("{\"name\":\"kai\",\"pin\":\"1234\"}", Encoding.UTF8, "application/json"));
        var cookie = login.Headers.GetValues("Set-Cookie").First().Split(';')[0];
        Assert.Equal("img:kai", await (await Get(c, "/tv/preview/img/2", cookie: cookie)).Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task K_is_only_accepted_on_preview_paths_and_only_on_get()
    {
        await using var f = new Fixture();
        f.AddUser("kai", "1234");
        var c = await f.Client();
        Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync("/api/me?k=dev-key-123")).StatusCode);
        var post = await c.PostAsync("/tv/preview.json?k=dev-key-123", new StringContent(""));
        Assert.Equal(HttpStatusCode.Unauthorized, post.StatusCode);
    }

    [Fact]
    public async Task Preview_is_open_while_the_gate_is_off_or_not_required()
    {
        await using (var off = new Fixture(secret: null))
        {
            var c = await off.Client();
            Assert.Equal(HttpStatusCode.OK, (await c.GetAsync("/tv/preview.json")).StatusCode);
        }
        await using (var noUsers = new Fixture())
        {
            var c = await noUsers.Client();
            var r = await c.GetAsync("/tv/preview.json");
            Assert.Equal(HttpStatusCode.OK, r.StatusCode);
            // no k on the request: none in the image URLs
            Assert.Equal("http://localhost/tv/preview/img/1.jpg",
                (await Json(r)).GetProperty("sections")[0].GetProperty("tiles")[0].GetProperty("image_url").GetString());
        }
        await using (var noDevice = new Fixture(device: null))
        {
            noDevice.AddUser("kai", "1234");
            var c = await noDevice.Client();
            Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync("/tv/preview.json?k=")).StatusCode);
        }
    }

    [Fact]
    public void Preview_path_matching_is_by_segment()
    {
        var auth = new TransitAuth(new TransitAuthOptions { Secret = "s", DeviceKey = "d" });
        Assert.True(auth.IsPreviewPath("/tv/preview.json"));
        Assert.True(auth.IsPreviewPath("/TV/Preview/img/1.jpg"));
        Assert.False(auth.IsPreviewPath("/tv/preview.jsonx"));
        Assert.False(auth.IsPreviewPath("/tv/manifest.json"));
        Assert.True(auth.IsGated("/tv/preview.json"));
        Assert.False(auth.IsGated("/tv/app.js"));
        Assert.True(auth.IsGated("/api/x"));
        Assert.False(auth.IsGated("/api/log"));
        Assert.True(auth.DeviceKeyMatches("d"));
        Assert.False(auth.DeviceKeyMatches(""));
        Assert.False(auth.DeviceKeyMatches(null));
        Assert.False(auth.DeviceKeyMatches("dd"));
    }

    static async Task<HttpResponseMessage> Get(HttpClient c, string path, string? cookie = null, string? device = null)
    {
        var req = new HttpRequestMessage(HttpMethod.Get, path);
        if (cookie is not null) req.Headers.Add("Cookie", cookie);
        if (device is not null) req.Headers.Add(TransitAuth.DeviceHeader, device);
        return await c.SendAsync(req);
    }

    static async Task<JsonElement> Json(HttpResponseMessage r) => JsonDocument.Parse(await r.Content.ReadAsStringAsync()).RootElement;
}
