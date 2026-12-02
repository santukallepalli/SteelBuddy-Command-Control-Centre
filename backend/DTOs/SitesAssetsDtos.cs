using BuddyCommand.Api.Models;

namespace BuddyCommand.Api.DTOs;

public record SiteDto(
    Guid Id,
    string Name,
    SiteType SiteType,
    string Location,
    bool IsActive,
    DateTimeOffset CreatedAt,
    int TotalAssets,
    int OnlineAssets,
    int DegradedAssets,
    int OfflineAssets);

public record CreateSiteRequest(
    string Name,
    SiteType SiteType,
    string Location,
    bool IsActive = true);

public record UpdateSiteRequest(
    string? Name,
    SiteType? SiteType,
    string? Location,
    bool? IsActive);

public record AssetDto(
    Guid Id,
    Guid SiteId,
    string SiteName,
    AssetType AssetType,
    string Name,
    string SourceIdentifier,
    string? RtspUrl,
    string OwnerName,
    string SupportContact,
    AssetStatus Status,
    DateTimeOffset? LastHeartbeat,
    DateTimeOffset? LastValidDataAt);

public record CreateAssetRequest(
    Guid SiteId,
    AssetType AssetType,
    string Name,
    string SourceIdentifier,
    string OwnerName,
    string SupportContact,
    AssetStatus Status = AssetStatus.Online,
    string? RtspUrl = null);

public record UpdateAssetRequest(
    Guid? SiteId,
    AssetType? AssetType,
    string? Name,
    string? SourceIdentifier,
    string? OwnerName,
    string? SupportContact,
    AssetStatus? Status,
    string? RtspUrl = null);
