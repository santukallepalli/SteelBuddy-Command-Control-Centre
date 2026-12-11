using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using BuddyCommand.Api.Data;
using BuddyCommand.Api.DTOs;
using BuddyCommand.Api.Middleware;
using BuddyCommand.Api.Models;
using BuddyCommand.Api.Options;
using BuddyCommand.Api.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;

var builder = WebApplication.CreateBuilder(args);

builder.Services.Configure<JwtOptions>(builder.Configuration.GetSection(JwtOptions.SectionName));
builder.Services.Configure<OperationsOptions>(builder.Configuration.GetSection(OperationsOptions.SectionName));
builder.Services.Configure<MediaGatewayOptions>(builder.Configuration.GetSection(MediaGatewayOptions.SectionName));
builder.Services.Configure<MediaMtxOptions>(builder.Configuration.GetSection(MediaMtxOptions.SectionName));
builder.Services.Configure<Way4TrackOptions>(builder.Configuration.GetSection(Way4TrackOptions.SectionName));

builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
    });

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "Buddy Command Control Centre API",
        Version = "v1",
        Description = "Operations API for Steel Buddy Command Control Centre (Visakhapatnam Pilot)."
    });

    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Enter JWT Bearer token."
    });

    options.AddSecurityRequirement(document => new OpenApiSecurityRequirement
    {
        [new OpenApiSecuritySchemeReference("Bearer", document)] = []
    });
});

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(connectionString));

var jwtOptions = builder.Configuration.GetSection(JwtOptions.SectionName).Get<JwtOptions>() ?? new JwtOptions();
var signingKeyBytes = Encoding.UTF8.GetBytes(jwtOptions.SecretKey ?? string.Empty);
if (signingKeyBytes.Length < 32)
{
    throw new InvalidOperationException(
        "Jwt:SecretKey is missing or shorter than 32 bytes. Configure a strong HMAC-SHA256 signing key.");
}

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtOptions.Issuer,
            ValidateAudience = true,
            ValidAudience = jwtOptions.Audience,
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(30),
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(signingKeyBytes)
        };

        options.Events = new JwtBearerEvents
        {
            OnChallenge = async context =>
            {
                context.HandleResponse();
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                context.Response.ContentType = "application/json";
                var payload = new ApiErrorResponse(
                    Error: "Authentication required.",
                    Details: string.IsNullOrWhiteSpace(context.ErrorDescription) ? null : context.ErrorDescription,
                    Timestamp: DateTimeOffset.UtcNow);
                await context.Response.WriteAsync(JsonSerializer.Serialize(payload, new JsonSerializerOptions
                {
                    PropertyNamingPolicy = JsonNamingPolicy.CamelCase
                }));
            },
            OnForbidden = async context =>
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                context.Response.ContentType = "application/json";
                var payload = new ApiErrorResponse(
                    Error: "You do not have permission to perform this action.",
                    Details: null,
                    Timestamp: DateTimeOffset.UtcNow);
                await context.Response.WriteAsync(JsonSerializer.Serialize(payload, new JsonSerializerOptions
                {
                    PropertyNamingPolicy = JsonNamingPolicy.CamelCase
                }));
            }
        };
    });

builder.Services.AddAuthorization();

builder.Services.AddScoped<IPasswordHasher<User>, PasswordHasher<User>>();
builder.Services.AddScoped<IAuditService, AuditService>();
builder.Services.AddScoped<ISystemStatusService, SystemStatusService>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IAdminUsersService, AdminUsersService>();
builder.Services.AddScoped<ISitesAssetsService, SitesAssetsService>();
builder.Services.AddScoped<IShiftsService, ShiftsService>();
builder.Services.AddScoped<IIncidentsService, IncidentsService>();
builder.Services.AddScoped<IOperationsService, OperationsService>();
builder.Services.AddScoped<IWallService, WallService>();
builder.Services.AddScoped<IHealthService, HealthService>();
builder.Services.AddScoped<IReportsAuditService, ReportsAuditService>();
builder.Services.AddHttpClient<IMediaMtxControlClient, MediaMtxControlClient>((serviceProvider, client) =>
{
    var options = serviceProvider.GetRequiredService<IOptions<MediaMtxOptions>>().Value;
    var timeoutSeconds = options.TimeoutSeconds > 0 ? options.TimeoutSeconds : 5;
    client.Timeout = TimeSpan.FromSeconds(timeoutSeconds);

    var rawBaseUrl = options.ApiBaseUrl?.Trim().TrimEnd('/');
    if (!string.IsNullOrWhiteSpace(rawBaseUrl) &&
        Uri.TryCreate($"{rawBaseUrl}/", UriKind.Absolute, out var baseUri))
    {
        client.BaseAddress = baseUri;
    }
});
builder.Services.AddHostedService<MediaMtxStartupSyncService>();
builder.Services.AddSingleton<IWay4TrackTokenProvider, Way4TrackTokenProvider>();
builder.Services.AddSingleton<IWay4TrackLiveStore, Way4TrackLiveStore>();
builder.Services.AddHttpClient<IWay4TrackClient, Way4TrackClient>((serviceProvider, client) =>
{
    var options = serviceProvider.GetRequiredService<IOptions<Way4TrackOptions>>().Value;
    var timeoutSeconds = options.RequestTimeoutSeconds > 0 ? options.RequestTimeoutSeconds : 15;
    client.Timeout = TimeSpan.FromSeconds(timeoutSeconds);
});
builder.Services.AddSingleton<IWay4TrackSyncService, Way4TrackSyncService>();
builder.Services.AddHostedService<Way4TrackPollingService>();

var configOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
var csvOrigins = (builder.Configuration["ALLOWED_CORS_ORIGINS"] ?? string.Empty)
    .Split([',', ';'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
var allowedOrigins = configOrigins
    .Concat(csvOrigins)
    .Where(origin => !string.IsNullOrWhiteSpace(origin))
    .Select(origin => origin.Trim().TrimEnd('/'))
    .Distinct(StringComparer.OrdinalIgnoreCase)
    .ToArray();

builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendPolicy", policy =>
    {
        if (allowedOrigins.Length > 0)
        {
            policy.WithOrigins(allowedOrigins)
                .AllowAnyHeader()
                .AllowAnyMethod();
        }
    });
});

var app = builder.Build();

if (app.Configuration.GetValue<bool>("Database:AutoMigrateOnStartup"))
{
    await using var scope = app.Services.CreateAsyncScope();
    var dbContext = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var startupLogger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("StartupMigration");
    startupLogger.LogInformation("Applying pending EF Core database migrations on startup...");
    await dbContext.Database.MigrateAsync();
    startupLogger.LogInformation("EF Core database migrations applied successfully.");
}

app.UseMiddleware<GlobalExceptionMiddleware>();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseCors("FrontendPolicy");
app.UseAuthentication();
app.UseAuthorization();
app.MapGet("/health", () => Results.Ok(new
{
    status = "healthy",
    timestamp = DateTimeOffset.UtcNow
})).AllowAnonymous();
app.MapControllers();

app.Run();
