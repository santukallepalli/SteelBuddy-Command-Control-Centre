namespace BuddyCommand.Api.DTOs;

public record RoleDto(
    Guid Id,
    string Name);

public record UserRoleGrantDto(
    Guid Id,
    Guid RoleId,
    string RoleName,
    Guid? SiteId,
    string? SiteName,
    string? AssetScope,
    DateTimeOffset EffectiveFrom,
    DateTimeOffset? EffectiveTo,
    bool IsCurrentlyActive);

public record AdminUserDto(
    Guid Id,
    string FullName,
    string Email,
    bool IsActive,
    DateTimeOffset CreatedAt,
    int ActiveSessionCount,
    IReadOnlyList<string> EffectiveRoles,
    IReadOnlyList<UserRoleGrantDto> RoleGrants);

public record CreateUserRequest(
    string FullName,
    string Email,
    string Password,
    bool IsActive = true);

public record UpdateUserRequest(
    string? FullName,
    string? Email,
    bool? IsActive,
    string? NewPassword = null);

public record GrantUserRoleRequest(
    Guid RoleId,
    Guid? SiteId,
    string? AssetScope,
    DateTimeOffset? EffectiveFrom,
    DateTimeOffset? EffectiveTo);

public record AccessibleSiteDto(
    Guid Id,
    string Name,
    string SiteType,
    string Location);

public record EffectiveAccessPreviewDto(
    Guid UserId,
    string FullName,
    string Email,
    bool IsActive,
    DateTimeOffset EvaluatedAtUtc,
    IReadOnlyList<string> EffectiveRoles,
    bool HasGlobalSiteAccess,
    IReadOnlyList<AccessibleSiteDto> AccessibleSites,
    IReadOnlyList<string> AssetScopes,
    bool CanAccessAdminPanel,
    bool CanSuperviseShifts,
    bool CanExportCctvFootage,
    IReadOnlyList<UserRoleGrantDto> ActiveGrants,
    IReadOnlyList<UserRoleGrantDto> InactiveOrScheduledGrants);

public record SessionRevokeResponse(
    Guid UserId,
    int RevokedCount);
