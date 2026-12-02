using System.Net.Mail;
using BuddyCommand.Api.Data;
using BuddyCommand.Api.DTOs;
using BuddyCommand.Api.Exceptions;
using BuddyCommand.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace BuddyCommand.Api.Services;

public interface IAdminUsersService
{
    Task<IReadOnlyList<AdminUserDto>> GetUsersAsync(string? search, bool? isActive, CancellationToken cancellationToken = default);
    Task<AdminUserDto> CreateUserAsync(CreateUserRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<AdminUserDto> UpdateUserAsync(Guid userId, UpdateUserRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<RoleDto>> GetRolesAsync(CancellationToken cancellationToken = default);
    Task<UserRoleGrantDto> GrantRoleAsync(Guid userId, GrantUserRoleRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task RevokeRoleAsync(Guid userId, Guid userRoleId, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<EffectiveAccessPreviewDto> GetEffectiveAccessAsync(Guid userId, CancellationToken cancellationToken = default);
    Task<SessionRevokeResponse> RevokeUserSessionsAsync(Guid userId, Guid actingUserId, CancellationToken cancellationToken = default);
}

public class AdminUsersService(
    AppDbContext dbContext,
    IPasswordHasher<User> passwordHasher,
    IAuditService auditService) : IAdminUsersService
{
    public async Task<IReadOnlyList<AdminUserDto>> GetUsersAsync(
        string? search,
        bool? isActive,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var query = dbContext.Users
            .Include(u => u.UserRoles)
                .ThenInclude(ur => ur.Role)
            .Include(u => u.UserRoles)
                .ThenInclude(ur => ur.Site)
            .AsNoTracking();

        if (isActive.HasValue)
        {
            query = query.Where(u => u.IsActive == isActive.Value);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = $"%{search.Trim()}%";
            query = query.Where(u =>
                EF.Functions.ILike(u.FullName, term) ||
                EF.Functions.ILike(u.Email, term));
        }

        var users = await query
            .OrderBy(u => u.FullName)
            .ToListAsync(cancellationToken);

        var activeSessionsByUser = await dbContext.RefreshTokens
            .Where(rt => rt.RevokedAt == null && rt.ExpiresAt > now)
            .GroupBy(rt => rt.UserId)
            .Select(g => new { UserId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.UserId, x => x.Count, cancellationToken);

        return users.Select(u => MapAdminUser(u, now, activeSessionsByUser.GetValueOrDefault(u.Id, 0))).ToList();
    }

    public async Task<AdminUserDto> CreateUserAsync(
        CreateUserRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.FullName))
        {
            throw new ValidationException("Full name is required.");
        }

        var normalizedEmail = ValidateAndNormalizeEmail(request.Email);

        if (string.IsNullOrWhiteSpace(request.Password) || request.Password.Length < 8)
        {
            throw new ValidationException("Initial password must be at least 8 characters long.");
        }

        var exists = await dbContext.Users
            .AnyAsync(u => u.Email.ToLower() == normalizedEmail, cancellationToken);

        if (exists)
        {
            throw new ConflictException($"A user with email '{normalizedEmail}' already exists.");
        }

        var now = DateTimeOffset.UtcNow;
        var user = new User
        {
            Id = Guid.NewGuid(),
            FullName = request.FullName.Trim(),
            Email = normalizedEmail,
            IsActive = request.IsActive,
            CreatedAt = now
        };
        user.PasswordHash = passwordHasher.HashPassword(user, request.Password);

        dbContext.Users.Add(user);
        auditService.Stage(
            actingUserId,
            "admin.user_created",
            "User",
            user.Id.ToString(),
            new { user.FullName, user.Email, user.IsActive });

        await dbContext.SaveChangesAsync(cancellationToken);

        return MapAdminUser(user, now, 0);
    }

    public async Task<AdminUserDto> UpdateUserAsync(
        Guid userId,
        UpdateUserRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var user = await dbContext.Users
            .Include(u => u.UserRoles)
                .ThenInclude(ur => ur.Role)
            .Include(u => u.UserRoles)
                .ThenInclude(ur => ur.Site)
            .FirstOrDefaultAsync(u => u.Id == userId, cancellationToken)
            ?? throw new NotFoundException("User not found.");

        if (request.IsActive == false && userId == actingUserId)
        {
            throw new ValidationException("You cannot deactivate your own active administrator account.");
        }

        var now = DateTimeOffset.UtcNow;
        var changedFields = new List<string>();

        if (!string.IsNullOrWhiteSpace(request.FullName))
        {
            user.FullName = request.FullName.Trim();
            changedFields.Add("fullName");
        }

        if (!string.IsNullOrWhiteSpace(request.Email))
        {
            var normalizedEmail = ValidateAndNormalizeEmail(request.Email);

            if (!string.Equals(user.Email, normalizedEmail, StringComparison.OrdinalIgnoreCase))
            {
                var duplicate = await dbContext.Users
                    .AnyAsync(u => u.Id != userId && u.Email.ToLower() == normalizedEmail, cancellationToken);
                if (duplicate)
                {
                    throw new ConflictException($"Another user with email '{normalizedEmail}' already exists.");
                }

                user.Email = normalizedEmail;
                changedFields.Add("email");
            }
        }

        var shouldRevokeSessions = false;

        if (!string.IsNullOrWhiteSpace(request.NewPassword))
        {
            if (request.NewPassword.Length < 8)
            {
                throw new ValidationException("New password must be at least 8 characters long.");
            }
            user.PasswordHash = passwordHasher.HashPassword(user, request.NewPassword);
            changedFields.Add("passwordReset");
            shouldRevokeSessions = true;
        }

        if (request.IsActive.HasValue && request.IsActive.Value != user.IsActive)
        {
            user.IsActive = request.IsActive.Value;
            changedFields.Add("isActive");
            if (!user.IsActive)
            {
                shouldRevokeSessions = true;
            }
        }

        var revokedCount = 0;
        if (shouldRevokeSessions)
        {
            revokedCount = await RevokeActiveTokensInternalAsync(user.Id, now, cancellationToken);
        }

        var action = request.IsActive == false && changedFields.Contains("isActive")
            ? "admin.user_deactivated"
            : request.IsActive == true && changedFields.Contains("isActive")
                ? "admin.user_activated"
                : "admin.user_updated";

        auditService.Stage(
            actingUserId,
            action,
            "User",
            user.Id.ToString(),
            new { changedFields, user.IsActive, revokedSessions = revokedCount });

        await dbContext.SaveChangesAsync(cancellationToken);

        var remainingActive = await dbContext.RefreshTokens
            .CountAsync(rt => rt.UserId == user.Id && rt.RevokedAt == null && rt.ExpiresAt > now, cancellationToken);

        return MapAdminUser(user, now, remainingActive);
    }

    public async Task<IReadOnlyList<RoleDto>> GetRolesAsync(CancellationToken cancellationToken = default)
    {
        var roles = await dbContext.Roles
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        return roles
            .Select(r => new RoleDto(r.Id, r.Name.ToString()))
            .OrderBy(r => r.Name, StringComparer.Ordinal)
            .ToList();
    }

    public async Task<UserRoleGrantDto> GrantRoleAsync(
        Guid userId,
        GrantUserRoleRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var userExists = await dbContext.Users.AnyAsync(u => u.Id == userId, cancellationToken);
        if (!userExists)
        {
            throw new NotFoundException("User not found.");
        }

        var role = await dbContext.Roles.FirstOrDefaultAsync(r => r.Id == request.RoleId, cancellationToken)
            ?? throw new NotFoundException("Role not found.");

        Site? site = null;
        if (request.SiteId.HasValue)
        {
            site = await dbContext.Sites.FirstOrDefaultAsync(s => s.Id == request.SiteId.Value, cancellationToken)
                ?? throw new NotFoundException("Site not found.");
        }

        var effectiveFrom = (request.EffectiveFrom ?? DateTimeOffset.UtcNow).ToUniversalTime();
        var effectiveTo = request.EffectiveTo?.ToUniversalTime();

        if (effectiveTo.HasValue && effectiveTo.Value <= effectiveFrom)
        {
            throw new ValidationException("Effective-to timestamp must be later than effective-from timestamp.");
        }

        var grant = new UserRole
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            RoleId = role.Id,
            SiteId = request.SiteId,
            AssetScope = string.IsNullOrWhiteSpace(request.AssetScope) ? null : request.AssetScope.Trim(),
            EffectiveFrom = effectiveFrom,
            EffectiveTo = effectiveTo
        };

        dbContext.UserRoles.Add(grant);
        auditService.Stage(
            actingUserId,
            "admin.user_role_granted",
            "UserRole",
            grant.Id.ToString(),
            new
            {
                userId,
                role = role.Name.ToString(),
                siteId = grant.SiteId,
                assetScope = grant.AssetScope,
                grant.EffectiveFrom,
                grant.EffectiveTo
            });

        await dbContext.SaveChangesAsync(cancellationToken);

        var now = DateTimeOffset.UtcNow;
        return new UserRoleGrantDto(
            Id: grant.Id,
            RoleId: role.Id,
            RoleName: role.Name.ToString(),
            SiteId: grant.SiteId,
            SiteName: site?.Name,
            AssetScope: grant.AssetScope,
            EffectiveFrom: grant.EffectiveFrom,
            EffectiveTo: grant.EffectiveTo,
            IsCurrentlyActive: UserAccessHelper.IsGrantActive(grant, now));
    }

    public async Task RevokeRoleAsync(
        Guid userId,
        Guid userRoleId,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var grant = await dbContext.UserRoles
            .Include(ur => ur.Role)
            .FirstOrDefaultAsync(ur => ur.Id == userRoleId && ur.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Role assignment was not found for this user.");

        dbContext.UserRoles.Remove(grant);
        auditService.Stage(
            actingUserId,
            "admin.user_role_revoked",
            "UserRole",
            grant.Id.ToString(),
            new
            {
                userId,
                role = grant.Role.Name.ToString(),
                siteId = grant.SiteId,
                assetScope = grant.AssetScope
            });

        await dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task<EffectiveAccessPreviewDto> GetEffectiveAccessAsync(
        Guid userId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var user = await dbContext.Users
            .Include(u => u.UserRoles)
                .ThenInclude(ur => ur.Role)
            .Include(u => u.UserRoles)
                .ThenInclude(ur => ur.Site)
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == userId, cancellationToken)
            ?? throw new NotFoundException("User not found.");

        var activeSites = await dbContext.Sites
            .Where(s => s.IsActive)
            .OrderBy(s => s.Name)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var activeGrants = user.IsActive
            ? user.UserRoles.Where(ur => UserAccessHelper.IsGrantActive(ur, now)).ToList()
            : [];

        var inactiveGrants = user.IsActive
            ? user.UserRoles.Where(ur => !UserAccessHelper.IsGrantActive(ur, now)).ToList()
            : user.UserRoles.ToList();

        var effectiveRoles = activeGrants
            .Select(ur => ur.Role.Name.ToString())
            .Distinct(StringComparer.Ordinal)
            .OrderBy(r => r, StringComparer.Ordinal)
            .ToList();

        var (hasGlobalSiteAccess, permittedSiteIds) = UserAccessHelper.ComputePermittedSites(activeGrants, activeSites);
        var permittedSet = permittedSiteIds.ToHashSet();

        var accessibleSites = activeSites
            .Where(s => permittedSet.Contains(s.Id))
            .Select(s => new AccessibleSiteDto(s.Id, s.Name, s.SiteType.ToString(), s.Location))
            .ToList();

        var assetScopes = activeGrants
            .Where(g => !string.IsNullOrWhiteSpace(g.AssetScope))
            .Select(g => g.AssetScope!)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(s => s, StringComparer.OrdinalIgnoreCase)
            .ToList();

        var canAccessAdminPanel = effectiveRoles.Contains(nameof(RoleName.PlatformAdmin));
        var canSuperviseShifts = canAccessAdminPanel || effectiveRoles.Contains(nameof(RoleName.ShiftSupervisor));
        // Separation of duties: PlatformAdmin manages access/configuration and is NOT auto-granted CCTV export rights.
        var canExportCctvFootage = effectiveRoles.Contains(nameof(RoleName.CctvEngineer))
            || effectiveRoles.Contains(nameof(RoleName.ShiftSupervisor));

        return new EffectiveAccessPreviewDto(
            UserId: user.Id,
            FullName: user.FullName,
            Email: user.Email,
            IsActive: user.IsActive,
            EvaluatedAtUtc: now,
            EffectiveRoles: effectiveRoles,
            HasGlobalSiteAccess: hasGlobalSiteAccess,
            AccessibleSites: accessibleSites,
            AssetScopes: assetScopes,
            CanAccessAdminPanel: canAccessAdminPanel,
            CanSuperviseShifts: canSuperviseShifts,
            CanExportCctvFootage: canExportCctvFootage,
            ActiveGrants: activeGrants.Select(g => MapGrant(g, now)).ToList(),
            InactiveOrScheduledGrants: inactiveGrants.Select(g => MapGrant(g, now)).ToList());
    }

    public async Task<SessionRevokeResponse> RevokeUserSessionsAsync(
        Guid userId,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var userExists = await dbContext.Users.AnyAsync(u => u.Id == userId, cancellationToken);
        if (!userExists)
        {
            throw new NotFoundException("User not found.");
        }

        var now = DateTimeOffset.UtcNow;
        var revokedCount = await RevokeActiveTokensInternalAsync(userId, now, cancellationToken);

        auditService.Stage(
            actingUserId,
            "admin.user_sessions_revoked",
            "User",
            userId.ToString(),
            new { revokedCount });

        await dbContext.SaveChangesAsync(cancellationToken);

        return new SessionRevokeResponse(userId, revokedCount);
    }

    private async Task<int> RevokeActiveTokensInternalAsync(
        Guid userId,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var activeTokens = await dbContext.RefreshTokens
            .Where(rt => rt.UserId == userId && rt.RevokedAt == null && rt.ExpiresAt > now)
            .ToListAsync(cancellationToken);

        foreach (var token in activeTokens)
        {
            token.RevokedAt = now;
        }

        return activeTokens.Count;
    }

    private static string ValidateAndNormalizeEmail(string? rawEmail)
    {
        var normalizedEmail = (rawEmail ?? string.Empty).Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(normalizedEmail) ||
            !MailAddress.TryCreate(normalizedEmail, out var parsed) ||
            !string.Equals(parsed.Address, normalizedEmail, StringComparison.OrdinalIgnoreCase) ||
            !parsed.Host.Contains('.') ||
            parsed.Host.StartsWith('.') ||
            parsed.Host.EndsWith('.'))
        {
            throw new ValidationException("A valid email address (for example, name@company.com) is required.");
        }

        return normalizedEmail;
    }

    private static AdminUserDto MapAdminUser(User user, DateTimeOffset now, int activeSessionCount)
    {
        var grantDtos = user.UserRoles
            .OrderBy(ur => ur.Role.Name.ToString(), StringComparer.Ordinal)
            .ThenBy(ur => ur.EffectiveFrom)
            .Select(ur => MapGrant(ur, now))
            .ToList();

        var effectiveRoles = user.IsActive
            ? UserAccessHelper.ExtractActiveRoleNames(user.UserRoles, now)
            : [];

        return new AdminUserDto(
            Id: user.Id,
            FullName: user.FullName,
            Email: user.Email,
            IsActive: user.IsActive,
            CreatedAt: user.CreatedAt,
            ActiveSessionCount: activeSessionCount,
            EffectiveRoles: effectiveRoles,
            RoleGrants: grantDtos);
    }

    private static UserRoleGrantDto MapGrant(UserRole grant, DateTimeOffset now)
    {
        return new UserRoleGrantDto(
            Id: grant.Id,
            RoleId: grant.RoleId,
            RoleName: grant.Role.Name.ToString(),
            SiteId: grant.SiteId,
            SiteName: grant.Site?.Name,
            AssetScope: grant.AssetScope,
            EffectiveFrom: grant.EffectiveFrom,
            EffectiveTo: grant.EffectiveTo,
            IsCurrentlyActive: UserAccessHelper.IsGrantActive(grant, now));
    }
}
