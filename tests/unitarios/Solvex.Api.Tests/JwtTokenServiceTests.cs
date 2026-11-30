using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using Solvex.Api.Entities;
using Solvex.Api.Services;
using Xunit;

namespace Solvex.Api.Tests;

public sealed class JwtTokenServiceTests
{
    private static readonly JwtOptions Settings = new() { Key = new string('k', 40), ExpirationHours = 2 };

    [Fact]
    public async Task Create_SignsTokenWithUserIdRoleAndCustomer()
    {
        var (token, expiresAt) = new JwtTokenService(Options.Create(Settings)).Create(new User { Id = 7, Email = "ana@correo.com", FullName = "Ana", Role = UserRole.Customer, CustomerId = 3 });
        var result = await new JsonWebTokenHandler().ValidateTokenAsync(token, new TokenValidationParameters
        {
            ValidIssuer = Settings.Issuer, ValidAudience = Settings.Audience, IssuerSigningKey = Settings.SigningKey(),
        });
        Assert.True(result.IsValid);
        Assert.Equal("7", result.Claims[JwtRegisteredClaimNames.Sub]);
        Assert.Equal("Customer", result.Claims[JwtTokenService.RoleClaim]);
        Assert.Equal("3", result.Claims["customer_id"]);
        Assert.InRange(expiresAt, DateTimeOffset.UtcNow.AddHours(1.9), DateTimeOffset.UtcNow.AddHours(2.1));
    }

    [Fact]
    public async Task Create_TokenIsRejectedWithAnotherKey()
    {
        var (token, _) = new JwtTokenService(Options.Create(Settings)).Create(new User { Id = 1, Email = "a@b.c", FullName = "A", Role = UserRole.Admin });
        var result = await new JsonWebTokenHandler().ValidateTokenAsync(token, new TokenValidationParameters
        {
            ValidIssuer = Settings.Issuer, ValidAudience = Settings.Audience, IssuerSigningKey = new JwtOptions { Key = new string('x', 40) }.SigningKey(),
        });
        Assert.False(result.IsValid);
    }
}
