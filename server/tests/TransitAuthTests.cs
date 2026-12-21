using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.TestHost;
using Transit;

namespace Transit.Tests;

/// <summary>A temp users.json, options with a fixed clock and few iterations, and a test server.</summary>
public sealed class Fixture : IAsyncDisposable
{
    public readonly string Dir = Path.Combine(Path.GetTempPath(), "transit-auth-" + Guid.NewGuid().ToString("N"));
    public DateTimeOffset Now = new(2026, 11, 29, 12, 0, 0, TimeSpan.Zero);
    public TransitAuthOptions Options { get; }
    WebApplication? app;

    public Fixture(string? secret = "s3cret", string? device = "dev-key-123")
    {
        Directory.CreateDirectory(Dir);
        Options = new TransitAuthOptions
        {
            AppName = "Test",
            Secret = secret,
            DeviceKey = device,
            UsersPath = Path.Combine(Dir, "users.json"),
            Iterations = 1000,
            Clock = () => Now,
        };
    }

    public string UsersPath => Options.UsersPath;

    public TransitAuth Auth => app?.Services.GetRequiredService<TransitAuth>() ?? new TransitAuth(Options);

    public void AddUser(string name, string pin, string? jellyfin = null)
    {
        new TransitUserStore(UsersPath).Change(list =>
        {
            var u = new TransitUser { Name = name, JellyfinUser = jellyfin, Version = 1 };
            TransitAuth.SetPin(u, pin, 1000);
            list.Add(u);
            return true;
        });
    }

    public async Task<HttpClient> Client()
    {
        var b = WebApplication.CreateSlimBuilder(new WebApplicationOptions { EnvironmentName = "Production" });
        b.WebHost.UseTestServer();
        b.Services.AddCors();
        b.Services.AddTransitAuth(o =>
        {
            o.AppName = Options.AppName;
            o.Secret = Options.Secret;
            o.DeviceKey = Options.DeviceKey;
            o.UsersPath = Options.UsersPath;
            o.Iterations = Options.Iterations;
            o.Clock = () => Now;
        });
        app = b.Build();
        app.UseCors(p => p.AllowAnyOrigin().WithMethods("GET", "POST", "PUT", "DELETE", "OPTIONS").WithTransitHeaders("X-App-Token"));
        app.UseTransitAuth();
        app.MapTransitAuth();
        app.MapGet("/api/me", new RequestDelegate(ctx =>
            ctx.Response.WriteAsync((TransitAuth.CurrentUser(ctx) ?? "-") + "|" + (TransitAuth.JellyfinUser(ctx) ?? "-"))));
        app.MapGet("/api/log/x", new RequestDelegate(ctx => ctx.Response.WriteAsync("log")));
        app.MapGet("/healthz", new RequestDelegate(ctx => ctx.Response.WriteAsync("ok")));
        app.MapGet("/tv/manifest.json", new RequestDelegate(ctx => ctx.Response.WriteAsync("{}")));
        app.MapGet("/index.html", new RequestDelegate(ctx => ctx.Response.WriteAsync("spa")));
        app.MapTransitPreview(ctx =>
        {
            var b = new TransitPreviewBuilder().Section("Continue watching");
            b.Tile("Dune", TransitPreview.Url(ctx, "/tv/preview/img/1.jpg"), TransitPreviewBuilder.Action("play", "1"), playable: true);
            return Task.FromResult(b.Build(Now));
        });
        app.MapTransitPreview("/custom/preview", _ => Task.FromResult(TransitPreview.Empty(Now)));
        app.MapGet("/tv/preview/img/{id}", new RequestDelegate(ctx => ctx.Response.WriteAsync("img:" + (TransitAuth.CurrentUser(ctx) ?? "-"))));
        app.MapGet("/tv/previewish", new RequestDelegate(ctx => ctx.Response.WriteAsync("open")));
        await app.StartAsync();
        return app.GetTestClient();
    }

    public async ValueTask DisposeAsync()
    {
        if (app is not null) await app.DisposeAsync();
        try { Directory.Delete(Dir, true); } catch (IOException) { }
    }
}

public class TransitAuthTests
{
    static StringContent Body(string json) => new(json, Encoding.UTF8, "application/json");

    static async Task<HttpResponseMessage> Login(HttpClient c, string name, string pin) =>
        await c.PostAsync("/api/auth/login", Body($"{{\"name\":\"{name}\",\"pin\":\"{pin}\"}}"));

    static string CookieOf(HttpResponseMessage r) =>
        r.Headers.GetValues("Set-Cookie").Single(h => h.StartsWith("transit_session=", StringComparison.Ordinal)).Split(';')[0];

    static async Task<HttpResponseMessage> Get(HttpClient c, string path, string? cookie = null, string? device = null)
    {
        var req = new HttpRequestMessage(HttpMethod.Get, path);
        if (cookie is not null) req.Headers.Add("Cookie", cookie);
        if (device is not null) req.Headers.Add(TransitAuth.DeviceHeader, device);
        return await c.SendAsync(req);
    }

    static async Task<HttpResponseMessage> Send(HttpClient c, HttpMethod m, string path, string? json, string? cookie = null, string? device = null)
    {
        var req = new HttpRequestMessage(m, path);
        if (json is not null) req.Content = Body(json);
        if (cookie is not null) req.Headers.Add("Cookie", cookie);
        if (device is not null) req.Headers.Add(TransitAuth.DeviceHeader, device);
        return await c.SendAsync(req);
    }

    static async Task<JsonElement> Json(HttpResponseMessage r) => JsonDocument.Parse(await r.Content.ReadAsStringAsync()).RootElement;

    // ---- hashing -------------------------------------------------------------------------------------------

    [Fact]
    public void Pins_are_pbkdf2_sha256_with_a_16_byte_salt_and_compare_in_constant_time()
    {
        var u = new TransitUser { Name = "a" };
        TransitAuth.SetPin(u, "1234", TransitAuth.DefaultIterations);
        Assert.Equal(210_000, u.Iterations);
        Assert.Equal(16, Convert.FromBase64String(u.Salt).Length);
        Assert.Equal(32, Convert.FromBase64String(u.PinHash).Length);
        Assert.True(TransitAuth.VerifyPin(u, "1234"));
        Assert.False(TransitAuth.VerifyPin(u, "1235"));
        Assert.Equal(TransitAuth.HashPin("1234", Convert.FromBase64String(u.Salt), u.Iterations), Convert.FromBase64String(u.PinHash));
        // A new salt each time.
        var v = new TransitUser { Name = "b" };
        TransitAuth.SetPin(v, "1234", 1000);
        Assert.NotEqual(u.Salt, v.Salt);
        Assert.False(TransitAuth.VerifyPin(new TransitUser { PinHash = "%%", Salt = "x" }, "1234"));
    }

    [Theory]
    [InlineData("1234", true)]
    [InlineData("12345678", true)]
    [InlineData("123", false)]
    [InlineData("123456789", false)]
    [InlineData("12a4", false)]
    [InlineData("", false)]
    [InlineData(null, false)]
    public void Pin_rules(string? pin, bool ok) => Assert.Equal(ok, TransitAuth.IsValidPin(pin));

    [Fact]
    public void Name_rules()
    {
        Assert.Equal("Kai", TransitAuth.CleanName("  Kai "));
        Assert.Null(TransitAuth.CleanName(""));
        Assert.Null(TransitAuth.CleanName("a|b"));
        Assert.Null(TransitAuth.CleanName("a\nb"));
        Assert.Null(TransitAuth.CleanName(new string('x', 41)));
    }

    // ---- cookie --------------------------------------------------------------------------------------------

    [Fact]
    public async Task Cookie_signs_verifies_rejects_tampering_and_ends_on_a_version_bump()
    {
        await using var f = new Fixture();
        f.AddUser("kai", "1234");
        var auth = f.Auth;
        var user = auth.Users.Find("kai")!;
        var token = auth.IssueToken(user, f.Now);
        Assert.Equal("kai", auth.VerifyToken(token)?.Name);
        // payload "." signature, both base64url
        Assert.Matches("^[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+$", token);
        // tampered payload or signature
        var dot = token.IndexOf('.');
        var forged = Convert.ToBase64String(Encoding.UTF8.GetBytes("kai|1|" + f.Now.ToUnixTimeSeconds())).TrimEnd('=').Replace('+', '-').Replace('/', '_');
        Assert.Null(auth.VerifyToken(forged + token[dot..].Replace('A', 'B')));
        Assert.Null(auth.VerifyToken(token[..^2] + (token[^2] == 'x' ? "yy" : "xx")));
        Assert.Null(auth.VerifyToken("garbage"));
        Assert.Null(auth.VerifyToken(null));
        // another secret
        var other = new TransitAuth(new TransitAuthOptions { Secret = "other", UsersPath = f.UsersPath, Clock = () => f.Now });
        Assert.Null(other.VerifyToken(token));
        // too old
        f.Now = f.Now.AddDays(401);
        Assert.Null(auth.VerifyToken(token));
        f.Now = f.Now.AddDays(-401);
        // PIN change bumps the version: the old session ends
        auth.Users.Change(list => { list[0].Version++; return true; });
        Assert.Null(auth.VerifyToken(token));
        Assert.NotNull(auth.VerifyToken(auth.IssueToken(auth.Users.Find("kai")!, f.Now)));
    }

    // ---- login, lockout, cookie attributes -----------------------------------------------------------------

    [Fact]
    public async Task Login_sets_an_httponly_lax_cookie_that_signs_requests_in()
    {
        await using var f = new Fixture();
        f.AddUser("kai", "1234", jellyfin: "alex");
        var c = await f.Client();
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(c, "/api/me")).StatusCode);
        var state = await Json(await Get(c, "/api/auth/state"));
        Assert.True(state.GetProperty("required").GetBoolean());
        Assert.False(state.GetProperty("signedIn").GetBoolean());
        Assert.False(state.GetProperty("device").GetBoolean());

        Assert.Equal(HttpStatusCode.Unauthorized, (await Login(c, "kai", "9999")).StatusCode);
        var ok = await Login(c, "KAI", "1234");
        Assert.Equal(HttpStatusCode.NoContent, ok.StatusCode);
        var set = ok.Headers.GetValues("Set-Cookie").Single().ToLowerInvariant();
        Assert.Contains("httponly", set);
        Assert.Contains("samesite=lax", set);
        Assert.Contains("path=/", set);
        Assert.Contains("max-age=34560000", set);
        Assert.DoesNotContain("secure", set);
        var cookie = CookieOf(ok);

        var me = await Get(c, "/api/me", cookie);
        Assert.Equal(HttpStatusCode.OK, me.StatusCode);
        Assert.Equal("kai|alex", await me.Content.ReadAsStringAsync());
        state = await Json(await Get(c, "/api/auth/state", cookie));
        Assert.True(state.GetProperty("signedIn").GetBoolean());
        Assert.Equal("kai", state.GetProperty("name").GetString());

        var names = await Json(await Get(c, "/api/auth/users"));
        Assert.Equal("kai", names[0].GetProperty("name").GetString());
        Assert.Equal(1, names.GetArrayLength());

        var outr = await Send(c, HttpMethod.Post, "/api/auth/logout", null, cookie);
        Assert.Equal(HttpStatusCode.NoContent, outr.StatusCode);
        Assert.Contains("transit_session=;", outr.Headers.GetValues("Set-Cookie").Single());
    }

    [Fact]
    public async Task Five_wrong_pins_lock_the_name_and_ip_for_60_seconds()
    {
        await using var f = new Fixture();
        f.AddUser("kai", "1234");
        var c = await f.Client();
        for (var i = 0; i < 4; i++) Assert.Equal(HttpStatusCode.Unauthorized, (await Login(c, "kai", "0000")).StatusCode);
        var locked = await Login(c, "kai", "0000");
        Assert.Equal((HttpStatusCode)423, locked.StatusCode);
        Assert.Equal(60, (await Json(locked)).GetProperty("retryAfter").GetInt32());
        // even the right PIN waits
        var still = await Login(c, "kai", "1234");
        Assert.Equal((HttpStatusCode)423, still.StatusCode);
        f.Now = f.Now.AddSeconds(45);
        Assert.Equal(15, (await Json(await Login(c, "kai", "1234"))).GetProperty("retryAfter").GetInt32());
        f.Now = f.Now.AddSeconds(16);
        Assert.Equal(HttpStatusCode.NoContent, (await Login(c, "kai", "1234")).StatusCode);

        // per (name, ip): another remote is not locked
        var auth = f.Auth;
        for (var i = 0; i < 5; i++) auth.Login("kai", "0000", "10.0.0.1");
        Assert.Equal(TransitLoginStatus.Locked, auth.Login("kai", "1234", "10.0.0.1").Status);
        Assert.Equal(TransitLoginStatus.Ok, auth.Login("kai", "1234", "10.0.0.2").Status);
        // unknown names count too, and never say so
        Assert.Equal(TransitLoginStatus.Wrong, auth.Login("nobody", "1234", "10.0.0.3").Status);
        Assert.Equal(TransitLoginStatus.Invalid, auth.Login("", "1234", "10.0.0.3").Status);
    }

    // ---- device --------------------------------------------------------------------------------------------

    [Fact]
    public async Task Device_header_authenticates_but_cannot_manage_users()
    {
        await using var f = new Fixture();
        f.AddUser("kai", "1234");
        var c = await f.Client();
        var me = await Get(c, "/api/me", device: "dev-key-123");
        Assert.Equal(HttpStatusCode.OK, me.StatusCode);
        Assert.Equal("device|-", await me.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(c, "/api/me", device: "dev-key-124")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(c, "/api/me", device: "")).StatusCode);
        // the raw key never works as a query parameter (media use ?tt=)
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(c, "/api/me?transit_device=dev-key-123")).StatusCode);
        var state = await Json(await Get(c, "/api/auth/state", device: "dev-key-123"));
        Assert.True(state.GetProperty("device").GetBoolean());
        Assert.False(state.GetProperty("signedIn").GetBoolean());
        Assert.Equal(HttpStatusCode.Forbidden, (await Get(c, "/api/auth/admin/users", device: "dev-key-123")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Send(c, HttpMethod.Post, "/api/auth/admin/users", "{\"name\":\"x\",\"pin\":\"1234\"}", device: "dev-key-123")).StatusCode);
    }

    [Fact]
    public async Task No_device_key_configured_means_no_device()
    {
        await using var f = new Fixture(device: null);
        f.AddUser("kai", "1234");
        var c = await f.Client();
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(c, "/api/me", device: "anything")).StatusCode);
    }

    // ---- off, open paths, preflight ------------------------------------------------------------------------

    [Fact]
    public async Task Without_a_secret_the_gate_is_off()
    {
        await using var f = new Fixture(secret: null);
        f.AddUser("kai", "1234");
        var c = await f.Client();
        Assert.Equal(HttpStatusCode.OK, (await Get(c, "/api/me")).StatusCode);
        Assert.Equal("-|-", await (await Get(c, "/api/me")).Content.ReadAsStringAsync());
        Assert.False((await Json(await Get(c, "/api/auth/state"))).GetProperty("required").GetBoolean());
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await Login(c, "kai", "1234")).StatusCode);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await Get(c, "/api/auth/admin/users")).StatusCode);
    }

    [Fact]
    public async Task Without_users_the_gate_is_not_required_and_the_first_user_can_be_added()
    {
        await using var f = new Fixture();
        var c = await f.Client();
        Assert.Equal(HttpStatusCode.OK, (await Get(c, "/api/me")).StatusCode);
        Assert.False((await Json(await Get(c, "/api/auth/state"))).GetProperty("required").GetBoolean());
        var made = await Send(c, HttpMethod.Post, "/api/auth/admin/users", "{\"name\":\"Kai\",\"pin\":\"2468\",\"jellyfinUser\":\"alex\"}");
        Assert.Equal(HttpStatusCode.Created, made.StatusCode);
        Assert.Equal("alex", (await Json(made)).GetProperty("jellyfinUser").GetString());
        // now required: anonymous admin calls stop
        Assert.True((await Json(await Get(c, "/api/auth/state"))).GetProperty("required").GetBoolean());
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(c, "/api/auth/admin/users")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(c, "/api/me")).StatusCode);
    }

    [Fact]
    public async Task Open_paths_and_non_api_paths_need_no_sign_in()
    {
        await using var f = new Fixture();
        f.AddUser("kai", "1234");
        var c = await f.Client();
        foreach (var p in new[] { "/healthz", "/tv/manifest.json", "/api/log/x", "/api/auth/state", "/api/auth/users", "/index.html", "/API/AUTH/STATE" })
            Assert.NotEqual(HttpStatusCode.Unauthorized, (await Get(c, p)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(c, "/api/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(c, "/api/logs")).StatusCode); // segment match, not text prefix
        Assert.Equal(HttpStatusCode.Unauthorized, (await Send(c, HttpMethod.Post, "/api/auth/logout", null)).StatusCode);
        Assert.True(f.Auth.IsOpen(new PathString("/tv")));
        Assert.False(f.Auth.IsOpen(new PathString("/tvx")));
    }

    [Fact]
    public async Task Preflight_passes_without_auth_and_allows_the_device_header()
    {
        await using var f = new Fixture();
        f.AddUser("kai", "1234");
        var c = await f.Client();
        var req = new HttpRequestMessage(HttpMethod.Options, "/api/me");
        req.Headers.Add("Origin", "null");
        req.Headers.Add("Access-Control-Request-Method", "GET");
        req.Headers.Add("Access-Control-Request-Headers", "x-transit-device,content-type,range,x-app-token");
        var res = await c.SendAsync(req);
        Assert.True(res.IsSuccessStatusCode, res.StatusCode.ToString());
        Assert.Equal("*", res.Headers.GetValues("Access-Control-Allow-Origin").Single());
        var allowed = string.Join(",", res.Headers.GetValues("Access-Control-Allow-Headers")).ToLowerInvariant();
        foreach (var h in new[] { "x-transit-device", "content-type", "range", "x-app-token" }) Assert.Contains(h, allowed);
        // a 401 still carries CORS, so the TV can read it
        var get = new HttpRequestMessage(HttpMethod.Get, "/api/me");
        get.Headers.Add("Origin", "null");
        var denied = await c.SendAsync(get);
        Assert.Equal(HttpStatusCode.Unauthorized, denied.StatusCode);
        Assert.Equal("*", denied.Headers.GetValues("Access-Control-Allow-Origin").Single());
        Assert.Contains("X-Transit-Device", TransitAuth.CorsHeaders);
    }

    // ---- admin ---------------------------------------------------------------------------------------------

    [Fact]
    public async Task Admin_changes_pins_renames_and_deletes_ending_old_sessions()
    {
        await using var f = new Fixture();
        f.AddUser("kai", "1234");
        f.AddUser("ana", "5678");
        var c = await f.Client();
        var kai = CookieOf(await Login(c, "kai", "1234"));
        var ana = CookieOf(await Login(c, "ana", "5678"));

        var list = await Json(await Get(c, "/api/auth/admin/users", kai));
        Assert.Equal(2, list.GetArrayLength());
        Assert.Equal(HttpStatusCode.BadRequest, (await Send(c, HttpMethod.Post, "/api/auth/admin/users", "{\"name\":\"x\",\"pin\":\"12\"}", kai)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Send(c, HttpMethod.Post, "/api/auth/admin/users", "{\"name\":\"ANA\",\"pin\":\"1234\"}", kai)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await Send(c, HttpMethod.Put, "/api/auth/admin/users/zed", "{\"pin\":\"1111\"}", kai)).StatusCode);

        // kai changes ana's PIN: ana's session ends, the new PIN works
        Assert.Equal(HttpStatusCode.OK, (await Send(c, HttpMethod.Put, "/api/auth/admin/users/ana", "{\"pin\":\"1111\"}", kai)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(c, "/api/me", ana)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await Login(c, "ana", "1111")).StatusCode);

        // kai changes their own PIN: a fresh cookie comes back with the answer
        var own = await Send(c, HttpMethod.Put, "/api/auth/admin/users/kai", "{\"pin\":\"4321\",\"jellyfinUser\":\"alex\"}", kai);
        Assert.Equal(HttpStatusCode.OK, own.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(c, "/api/me", kai)).StatusCode);
        kai = CookieOf(own);
        Assert.Equal("kai|alex", await (await Get(c, "/api/me", kai)).Content.ReadAsStringAsync());

        // rename (conflict first), then delete
        Assert.Equal(HttpStatusCode.Conflict, (await Send(c, HttpMethod.Put, "/api/auth/admin/users/ana", "{\"name\":\"Kai\"}", kai)).StatusCode);
        Assert.Equal("Anna", (await Json(await Send(c, HttpMethod.Put, "/api/auth/admin/users/ana", "{\"name\":\"Anna\"}", kai))).GetProperty("name").GetString());
        Assert.Equal(HttpStatusCode.NoContent, (await Send(c, HttpMethod.Delete, "/api/auth/admin/users/anna", null, kai)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await Send(c, HttpMethod.Delete, "/api/auth/admin/users/anna", null, kai)).StatusCode);
        Assert.Single(f.Auth.Users.All());
    }

    // ---- media token --------------------------------------------------------------------------------------

    [Fact]
    public async Task Media_token_signs_in_get_and_head_media_requests_only()
    {
        await using var f = new Fixture();
        f.AddUser("kai", "1234", jellyfin: "alex");
        var c = await f.Client();
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(c, "/api/auth/token")).StatusCode);

        // a user's token (cookie) and a device token (header)
        var cookie = CookieOf(await Login(c, "kai", "1234"));
        var body = await Json(await Get(c, "/api/auth/token", cookie));
        var tt = body.GetProperty("token").GetString()!;
        Assert.Equal(f.Now.AddHours(12).ToUnixTimeSeconds(), body.GetProperty("expires").GetInt64());
        Assert.Equal("kai|alex", await (await Get(c, "/api/me?tt=" + tt)).Content.ReadAsStringAsync());
        var head = await c.SendAsync(new HttpRequestMessage(HttpMethod.Head, "/api/me?tt=" + tt));
        Assert.NotEqual(HttpStatusCode.Unauthorized, head.StatusCode);
        var dev = (await Json(await Get(c, "/api/auth/token", device: "dev-key-123"))).GetProperty("token").GetString()!;
        Assert.Equal("device|-", await (await Get(c, "/api/me?tt=" + dev)).Content.ReadAsStringAsync());

        // never on POST / PUT / DELETE, never on /api/auth (admin, renewing itself)
        Assert.Equal(HttpStatusCode.Unauthorized, (await Send(c, HttpMethod.Post, "/api/auth/admin/users?tt=" + tt, "{\"name\":\"x\",\"pin\":\"1234\"}")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Send(c, HttpMethod.Delete, "/api/auth/admin/users/kai?tt=" + tt, null)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(c, "/api/auth/admin/users?tt=" + tt)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(c, "/api/auth/token?tt=" + tt)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Send(c, HttpMethod.Post, "/api/me?tt=" + tt, null)).StatusCode);

        // tampered, or a session cookie value passed as a token (another purpose label)
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(c, "/api/me?tt=" + tt[..^2] + (tt[^2] == 'x' ? "yy" : "xx"))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(c, "/api/me?tt=" + cookie.Split('=', 2)[1])).StatusCode);
        Assert.Null(f.Auth.VerifyToken(tt));

        // expired after 12 h
        f.Now = f.Now.AddHours(12).AddSeconds(1);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(c, "/api/me?tt=" + tt)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(c, "/api/me?tt=" + dev)).StatusCode);
    }

    [Fact]
    public async Task Media_token_ends_with_a_version_bump_or_a_new_device_key()
    {
        await using var f = new Fixture();
        f.AddUser("kai", "1234");
        var auth = f.Auth;
        var (tt, _) = auth.IssueMediaToken(auth.Users.Find("kai"), f.Now);
        Assert.Equal("kai", auth.VerifyMediaToken(tt).User?.Name);
        auth.Users.Change(list => { list[0].Version++; return true; });
        Assert.Null(auth.VerifyMediaToken(tt).User);

        var (dt, _) = auth.IssueMediaToken(null, f.Now);
        Assert.True(auth.VerifyMediaToken(dt).Device);
        var rotated = new TransitAuth(new TransitAuthOptions { Secret = "s3cret", DeviceKey = "new-key", UsersPath = f.UsersPath, Clock = () => f.Now });
        Assert.False(rotated.VerifyMediaToken(dt).Device);
        var noDevice = new TransitAuth(new TransitAuthOptions { Secret = "s3cret", DeviceKey = null, UsersPath = f.UsersPath, Clock = () => f.Now });
        Assert.False(noDevice.VerifyMediaToken(dt).Device);
    }

    // ---- the users file ------------------------------------------------------------------------------------

    [Fact]
    public async Task Users_file_is_written_atomically_in_the_shared_format_and_reread_when_it_changes()
    {
        await using var f = new Fixture();
        f.AddUser("kai", "1234", jellyfin: "alex");
        var doc = JsonDocument.Parse(File.ReadAllText(f.UsersPath)).RootElement;
        var u = doc.GetProperty("users")[0];
        foreach (var k in new[] { "name", "pinHash", "salt", "iterations", "jellyfinUser", "version" }) Assert.True(u.TryGetProperty(k, out _), k);
        Assert.Empty(Directory.GetFiles(f.Dir, "*.tmp"));

        var store = new TransitUserStore(f.UsersPath);
        Assert.Single(store.All());
        // another app (another process) adds a user: seen on the next read
        var other = new TransitUserStore(f.UsersPath);
        other.Change(list => { list.Add(new TransitUser { Name = "ana", PinHash = "x", Salt = "x", Iterations = 1, Version = 1 }); return true; });
        File.SetLastWriteTimeUtc(f.UsersPath, DateTime.UtcNow.AddSeconds(5));
        Assert.Equal(2, store.All().Count);

        // a broken file keeps the last good list; a broken file with none fails closed
        File.WriteAllText(f.UsersPath, "{ not json");
        File.SetLastWriteTimeUtc(f.UsersPath, DateTime.UtcNow.AddSeconds(10));
        Assert.Equal(2, store.All().Count);
        var fresh = new TransitAuth(f.Options);
        Assert.Empty(fresh.Users.All());
        Assert.True(fresh.Users.Corrupt);
        Assert.True(fresh.Required);
        Assert.Throws<InvalidDataException>(() => fresh.Users.Change(l => true));
    }

    // ---- CLI -----------------------------------------------------------------------------------------------

    [Fact]
    public async Task Cli_sets_a_pin_from_stdin_lists_and_deletes()
    {
        await using var f = new Fixture();
        var output = new StringWriter();
        var errors = new StringWriter();
        Assert.False(TransitAuth.RunCli(["--urls", "x"], new StringReader(""), output, errors, f.Options));
        Assert.True(TransitAuth.RunCli(["--transit-set-pin", "kai", "--jellyfin-user", "alex"], new StringReader("2468\n"), output, errors, f.Options));
        Assert.Contains("created kai", output.ToString());
        var auth = new TransitAuth(f.Options);
        var u = auth.Users.Find("kai")!;
        Assert.True(TransitAuth.VerifyPin(u, "2468"));
        Assert.Equal("alex", u.JellyfinUser);
        var v1 = u.Version;

        Assert.True(TransitAuth.RunCli(["--transit-set-pin", "kai"], new StringReader("1357"), output, errors, f.Options));
        Assert.Contains("updated kai", output.ToString());
        u = auth.Users.Find("kai")!;
        Assert.True(TransitAuth.VerifyPin(u, "1357"));
        Assert.True(u.Version > v1);
        Assert.Equal("alex", u.JellyfinUser);

        Assert.True(TransitAuth.RunCli(["--transit-list-users"], new StringReader(""), output, errors, f.Options));
        Assert.Contains("kai (jellyfin: alex)", output.ToString());

        var before = Environment.ExitCode;
        Assert.True(TransitAuth.RunCli(["--transit-set-pin", "kai"], new StringReader("12"), output, errors, f.Options));
        Assert.Contains("4-8 digits", errors.ToString());
        Assert.Equal(1, Environment.ExitCode);
        Environment.ExitCode = before;

        Assert.True(TransitAuth.RunCli(["--transit-delete-user", "kai"], new StringReader(""), output, errors, f.Options));
        Assert.Empty(auth.Users.All());
    }
}
