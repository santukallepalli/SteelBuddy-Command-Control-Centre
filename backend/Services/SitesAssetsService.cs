using BuddyCommand.Api.Data;
using BuddyCommand.Api.DTOs;
using BuddyCommand.Api.Exceptions;
using BuddyCommand.Api.Models;
using BuddyCommand.Api.Options;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace BuddyCommand.Api.Services;

public interface ISitesAssetsService
{
    Task<IReadOnlyList<SiteDto>> GetSitesAsync(Guid userId, string? search, SiteType? siteType, bool? isActive, CancellationToken cancellationToken = default);
    Task<SiteDto> CreateSiteAsync(CreateSiteRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<SiteDto> UpdateSiteAsync(Guid siteId, UpdateSiteRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<AssetDto>> GetAssetsAsync(Guid userId, Guid? siteId, AssetType? assetType, AssetStatus? status, string? search, CancellationToken cancellationToken = default);
    Task<AssetDto> CreateAssetAsync(CreateAssetRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<AssetDto> UpdateAssetAsync(Guid assetId, UpdateAssetRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task DeleteAssetAsync(Guid assetId, Guid actingUserId, CancellationToken cancellationToken = default);
}

public class SitesAssetsService(
    AppDbContext dbContext,
    IAuditService auditService,
    IMediaMtxControlClient mediaMtxControlClient,
    IOptions<MediaMtxOptions> mediaMtxOptions) : ISitesAssetsService
{
    public async Task<IReadOnlyList<SiteDto>> GetSitesAsync(
        Guid userId,
        string? search,
        SiteType? siteType,
        bool? isActive,
        CancellationToken cancellationToken = default)
    {
        var (hasGlobal, permittedSiteIds) = await UserAccessHelper.ResolveOperationalSiteScopeAsync(
            dbContext, userId, DateTimeOffset.UtcNow, cancellationToken);

        var query = dbContext.Sites
            .Include(s => s.Assets)
            .AsNoTracking();

        if (!hasGlobal)
        {
            query = query.Where(s => permittedSiteIds.Contains(s.Id));
        }

        if (siteType.HasValue)
        {
            query = query.Where(s => s.SiteType == siteType.Value);
        }

        if (isActive.HasValue)
        {
            query = query.Where(s => s.IsActive == isActive.Value);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = $"%{search.Trim()}%";
            query = query.Where(s =>
                EF.Functions.ILike(s.Name, term) ||
                EF.Functions.ILike(s.Location, term));
        }

        var sites = await query.OrderBy(s => s.Name).ToListAsync(cancellationToken);
        return sites.Select(MapSite).ToList();
    }

    public async Task<SiteDto> CreateSiteAsync(
        CreateSiteRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.Name) || string.IsNullOrWhiteSpace(request.Location))
        {
            throw new ValidationException("Site name and location are required.");
        }

        var trimmedName = request.Name.Trim();
        var duplicate = await dbContext.Sites
            .AnyAsync(s => s.Name.ToLower() == trimmedName.ToLower(), cancellationToken);

        if (duplicate)
        {
            throw new ConflictException($"A site named '{trimmedName}' already exists.");
        }

        var site = new Site
        {
            Id = Guid.NewGuid(),
            Name = trimmedName,
            SiteType = request.SiteType,
            Location = request.Location.Trim(),
            IsActive = request.IsActive,
            CreatedAt = DateTimeOffset.UtcNow
        };

        dbContext.Sites.Add(site);
        auditService.Stage(
            actingUserId,
            "admin.site_created",
            "Site",
            site.Id.ToString(),
            new { site.Name, siteType = site.SiteType.ToString(), site.Location, site.IsActive });

        await dbContext.SaveChangesAsync(cancellationToken);
        return MapSite(site);
    }

    public async Task<SiteDto> UpdateSiteAsync(
        Guid siteId,
        UpdateSiteRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var site = await dbContext.Sites
            .Include(s => s.Assets)
            .FirstOrDefaultAsync(s => s.Id == siteId, cancellationToken)
            ?? throw new NotFoundException("Site not found.");

        var changed = new List<string>();

        if (!string.IsNullOrWhiteSpace(request.Name))
        {
            var trimmedName = request.Name.Trim();
            if (!string.Equals(site.Name, trimmedName, StringComparison.OrdinalIgnoreCase))
            {
                var duplicate = await dbContext.Sites
                    .AnyAsync(s => s.Id != siteId && s.Name.ToLower() == trimmedName.ToLower(), cancellationToken);
                if (duplicate)
                {
                    throw new ConflictException($"Another site named '{trimmedName}' already exists.");
                }
            }

            site.Name = trimmedName;
            changed.Add("name");
        }

        if (request.SiteType.HasValue)
        {
            site.SiteType = request.SiteType.Value;
            changed.Add("siteType");
        }

        if (!string.IsNullOrWhiteSpace(request.Location))
        {
            site.Location = request.Location.Trim();
            changed.Add("location");
        }

        if (request.IsActive.HasValue && request.IsActive.Value != site.IsActive)
        {
            site.IsActive = request.IsActive.Value;
            changed.Add("isActive");
        }

        auditService.Stage(
            actingUserId,
            "admin.site_updated",
            "Site",
            site.Id.ToString(),
            new { changed, site.Name, site.IsActive });

        await dbContext.SaveChangesAsync(cancellationToken);
        return MapSite(site);
    }

    public async Task<IReadOnlyList<AssetDto>> GetAssetsAsync(
        Guid userId,
        Guid? siteId,
        AssetType? assetType,
        AssetStatus? status,
        string? search,
        CancellationToken cancellationToken = default)
    {
        var (hasGlobal, permittedSiteIds) = await UserAccessHelper.ResolveOperationalSiteScopeAsync(
            dbContext, userId, DateTimeOffset.UtcNow, cancellationToken);

        if (siteId.HasValue && !hasGlobal && !permittedSiteIds.Contains(siteId.Value))
        {
            throw new ForbiddenException("You do not have access to the requested site.");
        }

        var query = dbContext.Assets
            .Include(a => a.Site)
            .AsNoTracking();

        if (!hasGlobal)
        {
            query = query.Where(a => permittedSiteIds.Contains(a.SiteId));
        }

        if (siteId.HasValue)
        {
            query = query.Where(a => a.SiteId == siteId.Value);
        }

        if (assetType.HasValue)
        {
            query = query.Where(a => a.AssetType == assetType.Value);
        }

        if (status.HasValue)
        {
            query = query.Where(a => a.Status == status.Value);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = $"%{search.Trim()}%";
            query = query.Where(a =>
                EF.Functions.ILike(a.Name, term) ||
                EF.Functions.ILike(a.SourceIdentifier, term) ||
                EF.Functions.ILike(a.OwnerName, term) ||
                EF.Functions.ILike(a.SupportContact, term));
        }

        var assets = await query
            .OrderBy(a => a.Site.Name)
            .ThenBy(a => a.AssetType)
            .ThenBy(a => a.Name)
            .ToListAsync(cancellationToken);

        return assets.Select(a => MapAsset(a, a.Site.Name)).ToList();
    }

    public async Task<AssetDto> CreateAssetAsync(
        CreateAssetRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.Name) ||
            string.IsNullOrWhiteSpace(request.SourceIdentifier) ||
            string.IsNullOrWhiteSpace(request.OwnerName) ||
            string.IsNullOrWhiteSpace(request.SupportContact))
        {
            throw new ValidationException("Name, source identifier, owner name, and support contact are required.");
        }

        string? normalizedRtspUrl = null;
        if (!string.IsNullOrWhiteSpace(request.RtspUrl))
        {
            if (!MediaMtxOptions.IsValidRtspUrl(request.RtspUrl))
            {
                throw new ValidationException("RTSP URL must be a valid rtsp:// or rtsps:// URI.");
            }

            normalizedRtspUrl = request.RtspUrl.Trim();
        }

        var site = await dbContext.Sites.FirstOrDefaultAsync(s => s.Id == request.SiteId, cancellationToken)
            ?? throw new NotFoundException("Target site not found.");

        var sourceId = request.SourceIdentifier.Trim();
        var duplicate = await dbContext.Assets
            .AnyAsync(a => a.SiteId == request.SiteId && a.SourceIdentifier.ToLower() == sourceId.ToLower(), cancellationToken);

        if (duplicate)
        {
            throw new ConflictException($"An asset with source identifier '{sourceId}' already exists at '{site.Name}'.");
        }

        var asset = new Asset
        {
            Id = Guid.NewGuid(),
            SiteId = request.SiteId,
            AssetType = request.AssetType,
            Name = request.Name.Trim(),
            SourceIdentifier = sourceId,
            RtspUrl = normalizedRtspUrl,
            OwnerName = request.OwnerName.Trim(),
            SupportContact = request.SupportContact.Trim(),
            Status = request.Status
        };

        dbContext.Assets.Add(asset);
        auditService.Stage(
            actingUserId,
            "admin.asset_created",
            "Asset",
            asset.Id.ToString(),
            new
            {
                asset.SiteId,
                assetType = asset.AssetType.ToString(),
                asset.Name,
                asset.SourceIdentifier,
                hasRtspUrl = asset.RtspUrl is not null,
                status = asset.Status.ToString()
            });

        await dbContext.SaveChangesAsync(cancellationToken);
        await SyncCameraToMediaMtxAsync(asset, previousAssetType: null, previousSourceIdentifier: null, cancellationToken);
        return MapAsset(asset, site.Name);
    }

    public async Task<AssetDto> UpdateAssetAsync(
        Guid assetId,
        UpdateAssetRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var asset = await dbContext.Assets
            .Include(a => a.Site)
            .FirstOrDefaultAsync(a => a.Id == assetId, cancellationToken)
            ?? throw new NotFoundException("Asset not found.");

        var previousAssetType = asset.AssetType;
        var previousSourceIdentifier = asset.SourceIdentifier;

        if (request.RtspUrl is not null)
        {
            if (string.IsNullOrWhiteSpace(request.RtspUrl))
            {
                asset.RtspUrl = null;
            }
            else if (!MediaMtxOptions.IsValidRtspUrl(request.RtspUrl))
            {
                throw new ValidationException("RTSP URL must be a valid rtsp:// or rtsps:// URI.");
            }
            else
            {
                asset.RtspUrl = request.RtspUrl.Trim();
            }
        }

        var targetSiteId = request.SiteId ?? asset.SiteId;
        var targetSiteName = asset.Site.Name;

        if (request.SiteId.HasValue && request.SiteId.Value != asset.SiteId)
        {
            var site = await dbContext.Sites.FirstOrDefaultAsync(s => s.Id == request.SiteId.Value, cancellationToken)
                ?? throw new NotFoundException("Target site not found.");
            targetSiteName = site.Name;
        }

        var targetSourceId = !string.IsNullOrWhiteSpace(request.SourceIdentifier)
            ? request.SourceIdentifier.Trim()
            : asset.SourceIdentifier;

        if (targetSiteId != asset.SiteId ||
            !string.Equals(targetSourceId, asset.SourceIdentifier, StringComparison.OrdinalIgnoreCase))
        {
            var duplicate = await dbContext.Assets
                .AnyAsync(a =>
                    a.Id != assetId &&
                    a.SiteId == targetSiteId &&
                    a.SourceIdentifier.ToLower() == targetSourceId.ToLower(),
                    cancellationToken);

            if (duplicate)
            {
                throw new ConflictException($"An asset with source identifier '{targetSourceId}' already exists at '{targetSiteName}'.");
            }
        }

        asset.SiteId = targetSiteId;
        asset.SourceIdentifier = targetSourceId;

        if (request.AssetType.HasValue)
        {
            asset.AssetType = request.AssetType.Value;
        }

        if (!string.IsNullOrWhiteSpace(request.Name))
        {
            asset.Name = request.Name.Trim();
        }

        if (!string.IsNullOrWhiteSpace(request.OwnerName))
        {
            asset.OwnerName = request.OwnerName.Trim();
        }

        if (!string.IsNullOrWhiteSpace(request.SupportContact))
        {
            asset.SupportContact = request.SupportContact.Trim();
        }

        if (request.Status.HasValue)
        {
            asset.Status = request.Status.Value;
        }

        auditService.Stage(
            actingUserId,
            "admin.asset_updated",
            "Asset",
            asset.Id.ToString(),
            new
            {
                asset.SiteId,
                assetType = asset.AssetType.ToString(),
                asset.Name,
                asset.SourceIdentifier,
                hasRtspUrl = asset.RtspUrl is not null,
                status = asset.Status.ToString()
            });

        await dbContext.SaveChangesAsync(cancellationToken);
        await SyncCameraToMediaMtxAsync(asset, previousAssetType, previousSourceIdentifier, cancellationToken);
        return MapAsset(asset, targetSiteName);
    }

    public async Task DeleteAssetAsync(
        Guid assetId,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var asset = await dbContext.Assets
            .FirstOrDefaultAsync(a => a.Id == assetId, cancellationToken)
            ?? throw new NotFoundException("Asset not found.");

        var sourceIdentifier = asset.SourceIdentifier;
        var wasCamera = asset.AssetType == AssetType.CCTV_Channel;

        dbContext.Assets.Remove(asset);
        auditService.Stage(
            actingUserId,
            "admin.asset_deleted",
            "Asset",
            asset.Id.ToString(),
            new
            {
                asset.SiteId,
                assetType = asset.AssetType.ToString(),
                asset.Name,
                asset.SourceIdentifier
            });

        await dbContext.SaveChangesAsync(cancellationToken);

        if (wasCamera && !string.IsNullOrWhiteSpace(sourceIdentifier))
        {
            await mediaMtxControlClient.DeletePathAsync(sourceIdentifier, cancellationToken);
        }
    }

    private async Task SyncCameraToMediaMtxAsync(
        Asset asset,
        AssetType? previousAssetType,
        string? previousSourceIdentifier,
        CancellationToken cancellationToken)
    {
        var shouldDeletePreviousPath =
            previousAssetType == AssetType.CCTV_Channel &&
            !string.IsNullOrWhiteSpace(previousSourceIdentifier) &&
            (asset.AssetType != AssetType.CCTV_Channel ||
             !string.Equals(previousSourceIdentifier, asset.SourceIdentifier, StringComparison.Ordinal));

        if (shouldDeletePreviousPath)
        {
            await mediaMtxControlClient.DeletePathAsync(previousSourceIdentifier!, cancellationToken);
        }

        if (asset.AssetType != AssetType.CCTV_Channel)
        {
            return;
        }

        var isActiveStatus = asset.Status == AssetStatus.Online || asset.Status == AssetStatus.Degraded;
        if (!isActiveStatus)
        {
            await mediaMtxControlClient.DeletePathAsync(asset.SourceIdentifier, cancellationToken);
            return;
        }

        var resolvedRtsp = mediaMtxOptions.Value.ResolveRtspSource(asset.SourceIdentifier, asset.RtspUrl);
        if (!string.IsNullOrWhiteSpace(resolvedRtsp))
        {
            await mediaMtxControlClient.UpsertPathAsync(asset.SourceIdentifier, resolvedRtsp, cancellationToken);
        }
    }

    private static SiteDto MapSite(Site site)
    {
        return new SiteDto(
            Id: site.Id,
            Name: site.Name,
            SiteType: site.SiteType,
            Location: site.Location,
            IsActive: site.IsActive,
            CreatedAt: site.CreatedAt,
            TotalAssets: site.Assets.Count,
            OnlineAssets: site.Assets.Count(a => a.Status == AssetStatus.Online),
            DegradedAssets: site.Assets.Count(a => a.Status == AssetStatus.Degraded),
            OfflineAssets: site.Assets.Count(a => a.Status == AssetStatus.Offline));
    }

    private static AssetDto MapAsset(Asset asset, string siteName)
    {
        return new AssetDto(
            Id: asset.Id,
            SiteId: asset.SiteId,
            SiteName: siteName,
            AssetType: asset.AssetType,
            Name: asset.Name,
            SourceIdentifier: asset.SourceIdentifier,
            RtspUrl: asset.RtspUrl,
            OwnerName: asset.OwnerName,
            SupportContact: asset.SupportContact,
            Status: asset.Status,
            LastHeartbeat: asset.LastHeartbeat,
            LastValidDataAt: asset.LastValidDataAt);
    }
}
