using System.Security.Claims;
using System.Security.Cryptography;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using Solvex.Api.Entities;
using Solvex.Api.Repositories;
using Solvex.Api.Services;
using Swashbuckle.AspNetCore.SwaggerGen;

namespace Solvex.Api.Infrastructure;

/// <summary>Autenticación JWT, roles y límite de intentos de inicio de sesión.</summary>
public static class AuthSetup
{
    public const string StaffPolicy = "Staff";
    public const string AdminPolicy = "Admin";
    public const string CustomerPolicy = "Customer";
    public const string LoginRateLimit = "login";

    public static WebApplicationBuilder AddSolvexAuth(this WebApplicationBuilder builder)
    {
        var jwt = builder.Configuration.GetSection(JwtOptions.Section).Get<JwtOptions>() ?? new JwtOptions();
        if (string.IsNullOrWhiteSpace(jwt.Key))
        {
            if (!builder.Environment.IsDevelopment())
                throw new InvalidOperationException("Configura Jwt__Key (al menos 32 caracteres) o el secreto Jwt:Key.");
            // En desarrollo se genera una clave temporal: las sesiones se cierran al reiniciar la API.
            jwt.Key = Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));
        }
        if (jwt.Key.Length < 32) throw new InvalidOperationException("Jwt:Key debe tener al menos 32 caracteres.");

        builder.Services.Configure<JwtOptions>(options =>
        {
            options.Key = jwt.Key; options.Issuer = jwt.Issuer; options.Audience = jwt.Audience; options.ExpirationHours = jwt.ExpirationHours;
        });
        builder.Services.AddScoped<IUserRepository, UserRepository>();
        builder.Services.AddScoped<IAuthService, AuthService>();
        builder.Services.AddSingleton<ITokenService, JwtTokenService>();
        builder.Services.AddSingleton<IPasswordHasher<User>, PasswordHasher<User>>();

        builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(options =>
        {
            options.MapInboundClaims = false;
            options.TokenValidationParameters = new TokenValidationParameters
            {
                ValidIssuer = jwt.Issuer,
                ValidAudience = jwt.Audience,
                IssuerSigningKey = jwt.SigningKey(),
                ValidateIssuerSigningKey = true,
                ClockSkew = TimeSpan.FromMinutes(1),
                NameClaimType = JwtTokenService.NameClaim,
                RoleClaimType = JwtTokenService.RoleClaim,
            };
        });

        builder.Services.AddAuthorizationBuilder()
            .AddPolicy(StaffPolicy, p => p.RequireRole(nameof(UserRole.Admin), nameof(UserRole.Employee)))
            .AddPolicy(AdminPolicy, p => p.RequireRole(nameof(UserRole.Admin)))
            .AddPolicy(CustomerPolicy, p => p.RequireRole(nameof(UserRole.Customer)).RequireClaim("customer_id"))
            // Todo endpoint sin atributo propio queda reservado al personal de la librería.
            .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireRole(nameof(UserRole.Admin), nameof(UserRole.Employee)).Build());

        builder.Services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.OnRejected = (context, ct) => new ValueTask(Results.Problem(statusCode: 429,
                title: "Demasiados intentos. Espera un minuto e inténtalo nuevamente.").ExecuteAsync(context.HttpContext));
            options.AddPolicy(LoginRateLimit, http => RateLimitPartition.GetFixedWindowLimiter(
                http.Connection.RemoteIpAddress?.ToString() ?? "desconocido",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
        });
        return builder;
    }

    public static void AddBearerToSwagger(this SwaggerGenOptions options)
    {
        var scheme = new OpenApiSecurityScheme
        {
            Name = "Authorization", Type = SecuritySchemeType.Http, Scheme = "bearer", BearerFormat = "JWT", In = ParameterLocation.Header,
            Description = "Token obtenido en POST /api/auth/login.",
            Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" },
        };
        options.AddSecurityDefinition("Bearer", scheme);
        options.AddSecurityRequirement(new OpenApiSecurityRequirement { [scheme] = [] });
    }

    /// <summary>Crea el administrador inicial definido en Auth:InitialAdmin si la base todavía no tiene ninguno.</summary>
    public static async Task SeedInitialAdminAsync(this WebApplication app)
    {
        var section = app.Configuration.GetSection("Auth:InitialAdmin");
        var email = section["Email"]; var password = section["Password"];
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password)) return;
        try
        {
            using var scope = app.Services.CreateScope();
            var created = await scope.ServiceProvider.GetRequiredService<IAuthService>()
                .EnsureAdminAsync(section["FullName"] ?? "Administrador", email, password);
            if (created) app.Logger.LogInformation("Administrador inicial {Email} creado.", email);
        }
        catch (Exception error)
        {
            app.Logger.LogWarning(error, "No se pudo crear el administrador inicial. ¿Aplicaste la migración AddUsers?");
        }
    }

    public static int CustomerId(this ClaimsPrincipal user) =>
        int.TryParse(user.FindFirstValue("customer_id"), out var id) ? id : throw new UnauthorizedAccessException();

    public static int UserId(this ClaimsPrincipal user) =>
        int.TryParse(user.FindFirstValue(JwtRegisteredClaimNames.Sub), out var id) ? id : throw new UnauthorizedAccessException();
}
