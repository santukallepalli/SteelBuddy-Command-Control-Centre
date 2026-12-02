using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using BuddyCommand.Api.Data;
using BuddyCommand.Api.DTOs;
using BuddyCommand.Api.Exceptions;
using BuddyCommand.Api.Models;
using BuddyCommand.Api.Options;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace BuddyCommand.Api.Services;

public interface IAuthService
{
    Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken cancellationToken = default);
    Task<AuthResponse> RefreshAsync(RefreshTokenRequest request, CancellationToken cancellationToken = default);
    Task LogoutAsync(LogoutRequest request, Guid? authenticatedUserId, CancellationToken cancellationToken = default);
    Task<AuthenticatedUserDto> GetCurrentUserAsync(Guid userId, CancellationToken cancellationToken = default);
    Task ChangePasswordAsync(Guid userId, ChangePasswordRequest request, CancellationToken cancellationToken = default);
}

public class AuthService(
    AppDbContext dbContext,
    IPasswordHasher<User> passwordHasher,
    IAuditService auditService,
    IOptions<JwtOptions> jwtOptionsAccessor) : IAuthService
{
    private readonly JwtOptions _jwtOptions = jwtOptionsAccessor.Value;

    public async Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
        {
            throw new ValidationException("Email and password are required.");
        }

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var user = await dbContext.Users
            .Include(u => u.UserRoles)
                .ThenInclude(ur => ur.Role)
            .Include(u => u.UserRoles)
                .ThenInclude(ur => ur.Site)
            .FirstOrDefaultAsync(u => u.Email.ToLower() == normalizedEmail, cancellationToken);

        if (user is null)
        {
            await auditService.LogAsync(
                null,
                "auth.login_failed",
                "User",
                normalizedEmail,
                new { reason = "user_not_found" },
                cancellationToken);
            throw new UnauthorizedAppException("Invalid email or password.");
        }

        var verification = passwordHasher.VerifyHashedPassword(user, user.PasswordHash, request.Password);
        if (verification == PasswordVerificationResult.Failed)
        {
            await auditService.LogAsync(
                user.Id,
                "auth.login_failed",
                "User",
                user.Id.ToString(),
                new { reason = "invalid_password" },
                cancellationToken);
            throw new UnauthorizedAppException("Invalid email or password.");
        }

        if (!user.IsActive)
        {
            await auditService.LogAsync(
                user.Id,
                "auth.login_denied_inactive",
                "User",
                user.Id.ToString(),
                new { reason = "user_inactive" },
                cancellationToken);
            throw new UnauthorizedAppException("This user account has been deactivated.");
        }

        if (verification == PasswordVerificationResult.SuccessRehashNeeded)
        {
            user.PasswordHash = passwordHasher.HashPassword(user, request.Password);
        }

        var now = DateTimeOffset.UtcNow;
        var familyId = Guid.NewGuid();
        var rawRefreshToken = GenerateSecureRefreshToken();
        var refreshEntity = new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            TokenHash = HashToken(rawRefreshToken),
            FamilyId = familyId,
            IssuedAt = now,
            ExpiresAt = now.AddDays(_jwtOptions.RefreshTokenDays),
            DeviceLabel = NormalizeDeviceLabel(request.DeviceLabel)
        };

        dbContext.RefreshTokens.Add(refreshEntity);
        auditService.Stage(
            user.Id,
            "auth.login",
            "User",
            user.Id.ToString(),
            new { familyId, deviceLabel = refreshEntity.DeviceLabel });

        await dbContext.SaveChangesAsync(cancellationToken);

        var profile = await BuildAuthenticatedUserDtoAsync(user, now, cancellationToken);
        var (accessToken, expiresAt) = GenerateAccessToken(user, profile.Roles, now);

        return new AuthResponse(accessToken, rawRefreshToken, expiresAt, profile);
    }

    public async Task<AuthResponse> RefreshAsync(RefreshTokenRequest request, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.RefreshToken))
        {
            throw new UnauthorizedAppException("Refresh token is required.");
        }

        var now = DateTimeOffset.UtcNow;
        var tokenHash = HashToken(request.RefreshToken);

        var existing = await dbContext.RefreshTokens
            .Include(rt => rt.User)
                .ThenInclude(u => u.UserRoles)
                    .ThenInclude(ur => ur.Role)
            .Include(rt => rt.User)
                .ThenInclude(u => u.UserRoles)
                    .ThenInclude(ur => ur.Site)
            .FirstOrDefaultAsync(rt => rt.TokenHash == tokenHash, cancellationToken);

        if (existing is null)
        {
            throw new UnauthorizedAppException("Invalid refresh token.");
        }

        if (existing.RevokedAt is not null)
        {
            var familyTokens = await dbContext.RefreshTokens
                .Where(rt => rt.FamilyId == existing.FamilyId && rt.RevokedAt == null)
                .ToListAsync(cancellationToken);

            foreach (var token in familyTokens)
            {
                token.RevokedAt = now;
            }

            auditService.Stage(
                existing.UserId,
                "auth.refresh_reuse_detected",
                "RefreshTokenFamily",
                existing.FamilyId.ToString(),
                new { revokedFamilyTokens = familyTokens.Count });

            await dbContext.SaveChangesAsync(cancellationToken);
            throw new UnauthorizedAppException("Refresh token reuse detected. Session has been revoked.");
        }

        if (existing.ExpiresAt <= now || !existing.User.IsActive)
        {
            existing.RevokedAt = now;
            await dbContext.SaveChangesAsync(cancellationToken);
            throw new UnauthorizedAppException("Refresh token expired or account is deactivated.");
        }

        var rawNextRefreshToken = GenerateSecureRefreshToken();
        var nextRefresh = new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = existing.UserId,
            TokenHash = HashToken(rawNextRefreshToken),
            FamilyId = existing.FamilyId,
            IssuedAt = now,
            ExpiresAt = now.AddDays(_jwtOptions.RefreshTokenDays),
            DeviceLabel = NormalizeDeviceLabel(request.DeviceLabel) ?? existing.DeviceLabel
        };

        existing.RevokedAt = now;
        existing.ReplacedById = nextRefresh.Id;

        dbContext.RefreshTokens.Add(nextRefresh);
        await dbContext.SaveChangesAsync(cancellationToken);

        var profile = await BuildAuthenticatedUserDtoAsync(existing.User, now, cancellationToken);
        var (accessToken, expiresAt) = GenerateAccessToken(existing.User, profile.Roles, now);

        return new AuthResponse(accessToken, rawNextRefreshToken, expiresAt, profile);
    }

    public async Task LogoutAsync(
        LogoutRequest request,
        Guid? authenticatedUserId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        Guid? auditUserId = authenticatedUserId;
        Guid? familyId = null;

        if (!string.IsNullOrWhiteSpace(request.RefreshToken))
        {
            var tokenHash = HashToken(request.RefreshToken);
            var existing = await dbContext.RefreshTokens
                .FirstOrDefaultAsync(rt => rt.TokenHash == tokenHash, cancellationToken);

            if (existing is not null)
            {
                auditUserId ??= existing.UserId;
                familyId = existing.FamilyId;

                var familyTokens = await dbContext.RefreshTokens
                    .Where(rt => rt.FamilyId == existing.FamilyId && rt.RevokedAt == null)
                    .ToListAsync(cancellationToken);

                foreach (var token in familyTokens)
                {
                    token.RevokedAt = now;
                }
            }
        }

        if (auditUserId.HasValue || familyId.HasValue)
        {
            auditService.Stage(
                auditUserId,
                "auth.logout",
                "User",
                (auditUserId ?? Guid.Empty).ToString(),
                new { familyId });
            await dbContext.SaveChangesAsync(cancellationToken);
        }
    }

    public async Task<AuthenticatedUserDto> GetCurrentUserAsync(
        Guid userId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var user = await dbContext.Users
            .Include(u => u.UserRoles)
                .ThenInclude(ur => ur.Role)
            .Include(u => u.UserRoles)
                .ThenInclude(ur => ur.Site)
            .FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);

        if (user is null || !user.IsActive)
        {
            throw new UnauthorizedAppException("User session is no longer active.");
        }

        return await BuildAuthenticatedUserDtoAsync(user, now, cancellationToken);
    }

    public async Task ChangePasswordAsync(
        Guid userId,
        ChangePasswordRequest request,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.CurrentPassword) || string.IsNullOrWhiteSpace(request.NewPassword))
        {
            throw new ValidationException("Current password and new password are required.");
        }

        if (request.NewPassword.Length < 8)
        {
            throw new ValidationException("New password must be at least 8 characters long.");
        }

        if (request.CurrentPassword == request.NewPassword)
        {
            throw new ValidationException("New password must differ from your current password.");
        }

        var user = await dbContext.Users.FirstOrDefaultAsync(u => u.Id == userId, cancellationToken)
            ?? throw new UnauthorizedAppException("User account was not found.");

        if (!user.IsActive)
        {
            throw new UnauthorizedAppException("User account is deactivated.");
        }

        var verification = passwordHasher.VerifyHashedPassword(user, user.PasswordHash, request.CurrentPassword);
        if (verification == PasswordVerificationResult.Failed)
        {
            throw new ValidationException("Current password is incorrect.");
        }

        var now = DateTimeOffset.UtcNow;
        user.PasswordHash = passwordHasher.HashPassword(user, request.NewPassword);

        var keepHash = string.IsNullOrWhiteSpace(request.CurrentRefreshToken)
            ? null
            : HashToken(request.CurrentRefreshToken);

        var otherActiveTokens = await dbContext.RefreshTokens
            .Where(rt => rt.UserId == user.Id && rt.RevokedAt == null && rt.ExpiresAt > now)
            .ToListAsync(cancellationToken);

        var revokedOtherCount = 0;
        foreach (var token in otherActiveTokens)
        {
            if (keepHash is not null && token.TokenHash == keepHash)
            {
                continue;
            }
            token.RevokedAt = now;
            revokedOtherCount++;
        }

        auditService.Stage(
            user.Id,
            "auth.change_password",
            "User",
            user.Id.ToString(),
            new { revokedOtherSessions = revokedOtherCount });

        await dbContext.SaveChangesAsync(cancellationToken);
    }

    private async Task<AuthenticatedUserDto> BuildAuthenticatedUserDtoAsync(
        User user,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var activeGrants = user.UserRoles
            .Where(ur => UserAccessHelper.IsGrantActive(ur, now))
            .OrderBy(ur => ur.Role.Name.ToString(), StringComparer.Ordinal)
            .ToList();

        var roles = activeGrants
            .Select(ur => ur.Role.Name.ToString())
            .Distinct(StringComparer.Ordinal)
            .OrderBy(r => r, StringComparer.Ordinal)
            .ToList();

        var activeSites = await dbContext.Sites
            .Where(s => s.IsActive)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var (hasGlobalSiteAccess, permittedSiteIds) = UserAccessHelper.ComputePermittedSites(activeGrants, activeSites);

        var grantDtos = activeGrants.Select(ur => new ActiveRoleGrantDto(
            Id: ur.Id,
            Role: ur.Role.Name.ToString(),
            SiteId: ur.SiteId,
            SiteName: ur.Site?.Name,
            AssetScope: ur.AssetScope,
            EffectiveFrom: ur.EffectiveFrom,
            EffectiveTo: ur.EffectiveTo)).ToList();

        return new AuthenticatedUserDto(
            Id: user.Id,
            FullName: user.FullName,
            Email: user.Email,
            IsActive: user.IsActive,
            Roles: roles,
            ActiveRoleGrants: grantDtos,
            HasGlobalSiteAccess: hasGlobalSiteAccess,
            PermittedSiteIds: permittedSiteIds);
    }

    private (string Token, DateTimeOffset ExpiresAt) GenerateAccessToken(
        User user,
        IReadOnlyList<string> roles,
        DateTimeOffset now)
    {
        var keyBytes = Encoding.UTF8.GetBytes(_jwtOptions.SecretKey);
        if (keyBytes.Length < 32)
        {
            throw new InvalidOperationException("Jwt:SecretKey must be at least 32 bytes.");
        }

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Email, user.Email),
            new(ClaimTypes.Name, user.FullName),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
        };

        foreach (var role in roles)
        {
            claims.Add(new Claim(ClaimTypes.Role, role));
        }

        var expiresAt = now.AddMinutes(_jwtOptions.AccessTokenMinutes);
        var credentials = new SigningCredentials(
            new SymmetricSecurityKey(keyBytes),
            SecurityAlgorithms.HmacSha256);

        var jwt = new JwtSecurityToken(
            issuer: _jwtOptions.Issuer,
            audience: _jwtOptions.Audience,
            claims: claims,
            notBefore: now.UtcDateTime,
            expires: expiresAt.UtcDateTime,
            signingCredentials: credentials);

        return (new JwtSecurityTokenHandler().WriteToken(jwt), expiresAt);
    }

    private static string GenerateSecureRefreshToken()
    {
        var bytes = RandomNumberGenerator.GetBytes(64);
        return Convert.ToBase64String(bytes)
            .Replace('+', '-')
            .Replace('/', '_')
            .TrimEnd('=');
    }

    private static string HashToken(string rawToken)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(rawToken));
        return Convert.ToHexString(bytes);
    }

    private static string? NormalizeDeviceLabel(string? deviceLabel)
    {
        if (string.IsNullOrWhiteSpace(deviceLabel))
        {
            return null;
        }
        var trimmed = deviceLabel.Trim();
        return trimmed.Length <= 200 ? trimmed : trimmed[..200];
    }
}
