namespace BuddyCommand.Api.DTOs;

public record LoginRequest(
    string Email,
    string Password,
    string? DeviceLabel = null);

public record RefreshTokenRequest(
    string RefreshToken,
    string? DeviceLabel = null);

public record LogoutRequest(
    string? RefreshToken = null);

public record ChangePasswordRequest(
    string CurrentPassword,
    string NewPassword,
    string? CurrentRefreshToken = null);

public record ActiveRoleGrantDto(
    Guid Id,
    string Role,
    Guid? SiteId,
    string? SiteName,
    string? AssetScope,
    DateTimeOffset EffectiveFrom,
    DateTimeOffset? EffectiveTo);

public record AuthenticatedUserDto(
    Guid Id,
    string FullName,
    string Email,
    bool IsActive,
    IReadOnlyList<string> Roles,
    IReadOnlyList<ActiveRoleGrantDto> ActiveRoleGrants,
    bool HasGlobalSiteAccess,
    IReadOnlyList<Guid> PermittedSiteIds);

public record AuthResponse(
    string AccessToken,
    string RefreshToken,
    DateTimeOffset ExpiresAt,
    AuthenticatedUserDto User);
