using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using BuddyCommand.Api.Data;
using BuddyCommand.Api.DTOs.Operations;
using BuddyCommand.Api.DTOs.Wall;
using BuddyCommand.Api.Exceptions;
using BuddyCommand.Api.Models;
using BuddyCommand.Api.Options;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace BuddyCommand.Api.Services;

public interface IWallService
{
    Task<WallStateDto> GetWallStateAsync(Guid userId, Guid? siteId, bool sanitizeAuthor = true, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<WallLayoutDto>> GetWallLayoutsAsync(Guid userId, Guid? siteId, CancellationToken cancellationToken = default);
    Task<WallLayoutDto> CreateWallLayoutAsync(CreateWallLayoutRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<WallLayoutDto> PublishWallLayoutAsync(Guid layoutId, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<WallRollbackResultDto> RollbackWallLayoutAsync(Guid siteId, Guid actingUserId, CancellationToken cancellationToken = default);
}

public class WallService(
    AppDbContext dbContext,
    IAuditService auditService,
    IOptions<OperationsOptions> operationsOptionsAccessor,
    IOptions<MediaGatewayOptions> mediaGatewayOptionsAccessor,
    IOptions<Way4TrackOptions> way4TrackOptionsAccessor,
    IWay4TrackLiveStore way4TrackLiveStore) : IWallService
{
    private readonly OperationsOptions _operationsOptions = operationsOptionsAccessor.Value;
    private readonly MediaGatewayOptions _mediaGatewayOptions = mediaGatewayOptionsAccessor.Value;
    private readonly Way4TrackOptions _way4TrackOptions = way4TrackOptionsAccessor.Value;

    public async Task<WallStateDto> GetWallStateAsync(
        Guid userId,
        Guid? siteId,
        bool sanitizeAuthor = true,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var threshold = _operationsOptions.StaleSourceThresholdMinutes;
        var (hasGlobal, permittedSiteIds) =
            await UserAccessHelper.ResolveOperationalSiteScopeAsync(dbContext, userId, now, cancellationToken);

        if (siteId.HasValue && !hasGlobal && !permittedSiteIds.Contains(siteId.Value))
        {
            throw new ForbiddenException("You do not have access to the requested site.");
        }

        var sitesQuery = dbContext.Sites.Where(s => s.IsActive).AsNoTracking();
        if (!hasGlobal)
        {
            sitesQuery = sitesQuery.Where(s => permittedSiteIds.Contains(s.Id));
        }

        var pollIntervalSeconds = _way4TrackOptions.GetEffectivePollIntervalSeconds();
        var liveSnapshot = way4TrackLiveStore.GetSnapshot(
            now,
            threshold,
            pollIntervalSeconds,
            hasGlobal,
            permittedSiteIds);
        var effectiveFleetProviderStatus = _way4TrackOptions.IsConfigured
            ? liveSnapshot.ProviderStatus
            : "unconfigured";

        var sites = await sitesQuery
            .OrderBy(s => s.Name)
            .Select(s => new WallSiteOptionDto(s.Id, s.Name, s.SiteType))
            .ToListAsync(cancellationToken);

        if (sites.Count == 0)
        {
            return new WallStateDto(
                EvaluatedAtUtc: now,
                StaleThresholdMinutes: threshold,
                SelectedSiteId: null,
                SelectedSiteName: null,
                Sites: sites,
                HasPublishedLayout: false,
                PublishedLayout: null,
                CctvTiles: [],
                FleetTiles: [],
                DashboardTiles: [],
                CriticalAlerts: [],
                FleetProviderStatus: effectiveFleetProviderStatus,
                FleetLastSyncedAtUtc: liveSnapshot.LastSyncedAtUtc);
        }

        var permittedIdsList = sites.Select(s => s.Id).ToList();
        var publishedLayoutsQuery = dbContext.WallLayouts
            .Include(l => l.Site)
            .Where(l => l.IsPublished && permittedIdsList.Contains(l.SiteId))
            .AsNoTracking();

        if (!sanitizeAuthor)
        {
            publishedLayoutsQuery = publishedLayoutsQuery.Include(l => l.UpdatedByUser);
        }

        var publishedLayouts = await publishedLayoutsQuery.ToListAsync(cancellationToken);

        WallSiteOptionDto selectedSite;
        if (siteId.HasValue)
        {
            selectedSite = sites.FirstOrDefault(s => s.Id == siteId.Value)
                ?? throw new NotFoundException("Active site not found.");
        }
        else
        {
            var firstPublishedSiteId = publishedLayouts
                .OrderBy(l => l.Site.Name)
                .Select(l => l.SiteId)
                .FirstOrDefault();

            selectedSite = sites.FirstOrDefault(s => s.Id == firstPublishedSiteId) ?? sites[0];
        }

        var publishedLayout = publishedLayouts.FirstOrDefault(l => l.SiteId == selectedSite.Id);

        if (publishedLayout is null)
        {
            var siteCriticalOnly = await LoadSanitizedCriticalAlertsAsync(
                [selectedSite.Id], now, cancellationToken);

            return new WallStateDto(
                EvaluatedAtUtc: now,
                StaleThresholdMinutes: threshold,
                SelectedSiteId: selectedSite.Id,
                SelectedSiteName: selectedSite.Name,
                Sites: sites,
                HasPublishedLayout: false,
                PublishedLayout: null,
                CctvTiles: [],
                FleetTiles: [],
                DashboardTiles: [],
                CriticalAlerts: siteCriticalOnly,
                FleetProviderStatus: effectiveFleetProviderStatus,
                FleetLastSyncedAtUtc: liveSnapshot.LastSyncedAtUtc);
        }

        var isMixed = publishedLayout.LayoutType == WallLayoutType.Mixed;

        var cctvAssets = await dbContext.Assets
            .Where(a =>
                a.SiteId == selectedSite.Id &&
                a.AssetType == AssetType.CCTV_Channel)
            .OrderBy(a => a.SourceIdentifier)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var cctvTiles = (publishedLayout.LayoutType is WallLayoutType.CCTV or WallLayoutType.Mixed)
            ? cctvAssets.Select(c =>
            {
                var (age, isStale) = UserAccessHelper.EvaluateFreshness(
                    c.LastHeartbeat ?? c.LastValidDataAt, now, threshold, treatMissingAsStale: true);
                var (gatewayStatus, whepUrl) = _mediaGatewayOptions.ResolveEndpoint(c.SourceIdentifier);
                return new WallCctvTileDto(
                    Id: c.Id,
                    Name: c.Name,
                    SourceIdentifier: c.SourceIdentifier,
                    Status: c.Status,
                    LastHeartbeat: c.LastHeartbeat,
                    HeartbeatAgeMinutes: age,
                    IsStale: isStale,
                    GatewayStatus: gatewayStatus,
                    WhepUrl: whepUrl);
            }).ToList()
            : [];

        List<WallFleetTileDto> fleetTiles = [];
        if (publishedLayout.LayoutType is WallLayoutType.Fleet or WallLayoutType.Mixed)
        {
            if (_way4TrackOptions.IsConfigured)
            {
                var permittedTripsQuery = dbContext.VehiclesTrips
                    .Include(t => t.Site)
                    .Where(t => t.Site.IsActive)
                    .AsNoTracking();

                if (!hasGlobal)
                {
                    permittedTripsQuery = permittedTripsQuery.Where(t => permittedSiteIds.Contains(t.SiteId));
                }

                var permittedTrips = await permittedTripsQuery
                    .OrderByDescending(t => t.LastGpsAt)
                    .ToListAsync(cancellationToken);

                var tripById = permittedTrips.ToDictionary(t => t.Id);
                var tripByVehicleNo = permittedTrips
                    .GroupBy(t => t.VehicleNumber, StringComparer.OrdinalIgnoreCase)
                    .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);
                var tripByTrackerId = permittedTrips
                    .Where(t => !string.IsNullOrWhiteSpace(t.TrackerId))
                    .GroupBy(t => t.TrackerId, StringComparer.OrdinalIgnoreCase)
                    .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

                fleetTiles = liveSnapshot.Vehicles.Select(live =>
                {
                    VehicleTrip? matchedTrip = null;
                    if (live.MatchedTripId.HasValue && tripById.TryGetValue(live.MatchedTripId.Value, out var byId))
                    {
                        matchedTrip = byId;
                    }
                    else if (!string.IsNullOrWhiteSpace(live.VehicleNo) &&
                             tripByVehicleNo.TryGetValue(live.VehicleNo, out var byVehicle))
                    {
                        matchedTrip = byVehicle;
                    }
                    else if (!string.IsNullOrWhiteSpace(live.Imei) &&
                             tripByTrackerId.TryGetValue(live.Imei, out var byImei))
                    {
                        matchedTrip = byImei;
                    }

                    return new WallFleetTileDto(
                        Id: matchedTrip?.Id ?? CreateDeterministicGuid(GetLiveVehicleKey(live)),
                        VehicleNumber: live.VehicleNo,
                        TrackerId: string.IsNullOrWhiteSpace(live.Imei) ? live.VehicleNo : live.Imei,
                        TripReference: matchedTrip?.TripReference ?? (string.IsNullOrWhiteSpace(live.Branch) ? "Way4Track Live" : live.Branch!),
                        LastLat: live.Latitude,
                        LastLng: live.Longitude,
                        LastGpsAt: live.GpsActualTimeUtc ?? live.DeviceDatetimeUtc,
                        SignalAgeMinutes: live.SignalAgeMinutes,
                        IsStale: live.IsStale,
                        LoadStatus: matchedTrip?.LoadStatus ?? live.LoadStatus ?? LoadStatus.Unknown,
                        Eta: matchedTrip?.Eta,
                        DwellMinutes: matchedTrip?.DwellMinutes ?? 0,
                        TelemetryStatus: live.NormalizedStatus,
                        SpeedKmh: live.SpeedKmh,
                        HeadingDegrees: live.HeadingDegrees,
                        IgnitionOn: live.IgnitionOn,
                        PowerOn: live.PowerOn,
                        FuelLevel: live.FuelLevel,
                        OdometerKm: live.OdometerKm,
                        ExternalVoltage: live.ExternalVoltage,
                        Location: live.Location,
                        VehicleType: live.VehicleType,
                        DeviceModel: live.DeviceModel,
                        SatelliteCount: live.SatelliteCount,
                        GpsFixOn: live.GpsFixOn);
                }).ToList();
            }
            else
            {
                var siteTrips = await dbContext.VehiclesTrips
                    .Where(t => t.SiteId == selectedSite.Id)
                    .OrderBy(t => t.VehicleNumber)
                    .ThenBy(t => t.TripReference)
                    .AsNoTracking()
                    .ToListAsync(cancellationToken);

                // Fallback when Way4Track is unconfigured: mixed corporate office displays permitted active site trips.
                if (siteTrips.Count == 0 && isMixed)
                {
                    var fallbackTripsQuery = dbContext.VehiclesTrips
                        .Include(t => t.Site)
                        .Where(t => t.Site.IsActive)
                        .AsNoTracking();

                    if (!hasGlobal)
                    {
                        var permittedTrips = await fallbackTripsQuery
                            .Where(t => permittedSiteIds.Contains(t.SiteId))
                            .OrderBy(t => t.VehicleNumber)
                            .ThenBy(t => t.TripReference)
                            .ToListAsync(cancellationToken);

                        if (permittedTrips.Count > 0)
                        {
                            siteTrips = permittedTrips;
                        }
                        else if (selectedSite.SiteType == SiteType.Office)
                        {
                            siteTrips = await fallbackTripsQuery
                                .OrderBy(t => t.VehicleNumber)
                                .ThenBy(t => t.TripReference)
                                .ToListAsync(cancellationToken);
                        }
                    }
                    else
                    {
                        siteTrips = await fallbackTripsQuery
                            .OrderBy(t => t.VehicleNumber)
                            .ThenBy(t => t.TripReference)
                            .ToListAsync(cancellationToken);
                    }
                }

                fleetTiles = siteTrips.Select(t =>
                {
                    var (age, isStale) = UserAccessHelper.EvaluateFreshness(
                        t.LastGpsAt, now, threshold, treatMissingAsStale: true);
                    return new WallFleetTileDto(
                        Id: t.Id,
                        VehicleNumber: t.VehicleNumber,
                        TrackerId: t.TrackerId,
                        TripReference: t.TripReference,
                        LastLat: t.LastLat,
                        LastLng: t.LastLng,
                        LastGpsAt: t.LastGpsAt,
                        SignalAgeMinutes: age,
                        IsStale: isStale,
                        LoadStatus: t.LoadStatus,
                        Eta: t.Eta,
                        DwellMinutes: t.DwellMinutes);
                }).ToList();
            }
        }

        List<WallDashboardTileDto> dashboardTiles = [];
        if (publishedLayout.LayoutType is WallLayoutType.Dispatch or WallLayoutType.Mixed)
        {
            var reports = await dbContext.Assets
                .Where(a => a.SiteId == selectedSite.Id && a.AssetType == AssetType.Dashboard_Report)
                .OrderBy(a => a.Name)
                .AsNoTracking()
                .ToListAsync(cancellationToken);

            dashboardTiles = reports.Select(r =>
            {
                var (age, isStale) = UserAccessHelper.EvaluateFreshness(
                    r.LastValidDataAt ?? r.LastHeartbeat, now, threshold, treatMissingAsStale: true);
                return new WallDashboardTileDto(
                    Id: r.Id,
                    Name: r.Name,
                    SourceIdentifier: r.SourceIdentifier,
                    Status: r.Status,
                    LastValidDataAt: r.LastValidDataAt,
                    DataAgeMinutes: age,
                    IsStale: isStale);
            }).ToList();
        }

        var alertSiteScope = hasGlobal
            ? sites.Select(s => s.Id).ToList()
            : [selectedSite.Id];

        var criticalAlerts = await LoadSanitizedCriticalAlertsAsync(
            alertSiteScope, now, cancellationToken);

        return new WallStateDto(
            EvaluatedAtUtc: now,
            StaleThresholdMinutes: threshold,
            SelectedSiteId: selectedSite.Id,
            SelectedSiteName: selectedSite.Name,
            Sites: sites,
            HasPublishedLayout: true,
            PublishedLayout: MapLayoutDto(publishedLayout, sanitizeAuthor),
            CctvTiles: cctvTiles,
            FleetTiles: fleetTiles,
            DashboardTiles: dashboardTiles,
            CriticalAlerts: criticalAlerts,
            FleetProviderStatus: effectiveFleetProviderStatus,
            FleetLastSyncedAtUtc: liveSnapshot.LastSyncedAtUtc);
    }

    public async Task<IReadOnlyList<WallLayoutDto>> GetWallLayoutsAsync(
        Guid userId,
        Guid? siteId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var (hasGlobal, permittedSiteIds) =
            await UserAccessHelper.ResolveOperationalSiteScopeAsync(dbContext, userId, now, cancellationToken);

        if (siteId.HasValue && !hasGlobal && !permittedSiteIds.Contains(siteId.Value))
        {
            throw new ForbiddenException("You do not have access to the requested site.");
        }

        var query = dbContext.WallLayouts
            .Include(l => l.Site)
            .Include(l => l.UpdatedByUser)
            .Where(l => l.Site.IsActive)
            .AsNoTracking();

        if (!hasGlobal)
        {
            query = query.Where(l => permittedSiteIds.Contains(l.SiteId));
        }

        if (siteId.HasValue)
        {
            query = query.Where(l => l.SiteId == siteId.Value);
        }

        var layouts = await query
            .OrderBy(l => l.Site.Name)
            .ThenByDescending(l => l.IsPublished)
            .ThenByDescending(l => l.UpdatedAt)
            .ThenByDescending(l => l.Version)
            .ToListAsync(cancellationToken);

        return layouts.Select(l => MapLayoutDto(l)).ToList();
    }

    public async Task<WallLayoutDto> CreateWallLayoutAsync(
        CreateWallLayoutRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
        {
            throw new ValidationException("Wall layout name is required.");
        }

        if (request.IdleTimeoutSeconds is < 5 or > 3600)
        {
            throw new ValidationException("Idle timeout must be between 5 and 3600 seconds.");
        }

        var now = DateTimeOffset.UtcNow;
        var (hasGlobal, permittedSiteIds) =
            await UserAccessHelper.ResolveOperationalSiteScopeAsync(dbContext, actingUserId, now, cancellationToken);

        var site = await dbContext.Sites
            .FirstOrDefaultAsync(s => s.Id == request.SiteId && s.IsActive, cancellationToken)
            ?? throw new NotFoundException("Active site not found.");

        if (!hasGlobal && !permittedSiteIds.Contains(site.Id))
        {
            throw new ForbiddenException("You do not have permission to manage layouts for this site.");
        }

        var trimmedName = request.Name.Trim();
        var normalizedConfigJson = ValidateOrBuildConfigJson(request.ConfigJson, request.LayoutType, request.IdleTimeoutSeconds);

        var maxVersion = await dbContext.WallLayouts
            .Where(l => l.SiteId == site.Id && l.Name.ToLower() == trimmedName.ToLower())
            .Select(l => (int?)l.Version)
            .MaxAsync(cancellationToken);

        var nextVersion = (maxVersion ?? 0) + 1;

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        if (request.PublishImmediately)
        {
            var existingPublished = await dbContext.WallLayouts
                .Where(l => l.SiteId == site.Id && l.IsPublished)
                .ToListAsync(cancellationToken);

            foreach (var existing in existingPublished)
            {
                existing.IsPublished = false;
            }
        }

        var layout = new WallLayout
        {
            Id = Guid.NewGuid(),
            SiteId = site.Id,
            Name = trimmedName,
            LayoutType = request.LayoutType,
            ConfigJson = normalizedConfigJson,
            Version = nextVersion,
            IsPublished = request.PublishImmediately,
            IdleTimeoutSeconds = request.IdleTimeoutSeconds,
            UpdatedBy = actingUserId,
            UpdatedAt = now
        };

        dbContext.WallLayouts.Add(layout);

        auditService.Stage(
            actingUserId,
            "wall.layout_created",
            "WallLayout",
            layout.Id.ToString(),
            new
            {
                layout.SiteId,
                layout.Name,
                layoutType = layout.LayoutType.ToString(),
                layout.Version,
                layout.IsPublished,
                layout.IdleTimeoutSeconds
            });

        if (request.PublishImmediately)
        {
            auditService.Stage(
                actingUserId,
                "wall.layout_published",
                "WallLayout",
                layout.Id.ToString(),
                new { layout.SiteId, layout.Name, layout.Version });
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var loaded = await dbContext.WallLayouts
            .Include(l => l.Site)
            .Include(l => l.UpdatedByUser)
            .AsNoTracking()
            .FirstAsync(l => l.Id == layout.Id, cancellationToken);

        return MapLayoutDto(loaded);
    }

    public async Task<WallLayoutDto> PublishWallLayoutAsync(
        Guid layoutId,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var (hasGlobal, permittedSiteIds) =
            await UserAccessHelper.ResolveOperationalSiteScopeAsync(dbContext, actingUserId, now, cancellationToken);

        var target = await dbContext.WallLayouts
            .Include(l => l.Site)
            .Include(l => l.UpdatedByUser)
            .FirstOrDefaultAsync(l => l.Id == layoutId, cancellationToken)
            ?? throw new NotFoundException("Wall layout not found.");

        if (!hasGlobal && !permittedSiteIds.Contains(target.SiteId))
        {
            throw new ForbiddenException("You do not have permission to publish layouts for this site.");
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var siteLayouts = await dbContext.WallLayouts
            .Where(l => l.SiteId == target.SiteId)
            .ToListAsync(cancellationToken);

        foreach (var item in siteLayouts)
        {
            item.IsPublished = item.Id == target.Id;
        }

        target.UpdatedBy = actingUserId;
        target.UpdatedAt = now;

        auditService.Stage(
            actingUserId,
            "wall.layout_published",
            "WallLayout",
            target.Id.ToString(),
            new
            {
                target.SiteId,
                target.Name,
                target.Version,
                layoutType = target.LayoutType.ToString()
            });

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var reloaded = await dbContext.WallLayouts
            .Include(l => l.Site)
            .Include(l => l.UpdatedByUser)
            .AsNoTracking()
            .FirstAsync(l => l.Id == target.Id, cancellationToken);

        return MapLayoutDto(reloaded);
    }

    public async Task<WallRollbackResultDto> RollbackWallLayoutAsync(
        Guid siteId,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var (hasGlobal, permittedSiteIds) =
            await UserAccessHelper.ResolveOperationalSiteScopeAsync(dbContext, actingUserId, now, cancellationToken);

        var site = await dbContext.Sites
            .FirstOrDefaultAsync(s => s.Id == siteId && s.IsActive, cancellationToken)
            ?? throw new NotFoundException("Active site not found.");

        if (!hasGlobal && !permittedSiteIds.Contains(site.Id))
        {
            throw new ForbiddenException("You do not have permission to roll back layouts for this site.");
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var siteLayouts = await dbContext.WallLayouts
            .Include(l => l.Site)
            .Include(l => l.UpdatedByUser)
            .Where(l => l.SiteId == site.Id)
            .ToListAsync(cancellationToken);

        var currentPublished = siteLayouts.FirstOrDefault(l => l.IsPublished);

        WallLayout? previous = null;
        if (currentPublished is not null)
        {
            // Prefer prior version of same layout name first, otherwise most recently updated prior layout.
            previous = siteLayouts
                .Where(l =>
                    l.Id != currentPublished.Id &&
                    string.Equals(l.Name, currentPublished.Name, StringComparison.OrdinalIgnoreCase) &&
                    l.Version < currentPublished.Version)
                .OrderByDescending(l => l.Version)
                .ThenByDescending(l => l.UpdatedAt)
                .FirstOrDefault();

            previous ??= siteLayouts
                .Where(l => l.Id != currentPublished.Id)
                .OrderByDescending(l => l.UpdatedAt)
                .ThenByDescending(l => l.Version)
                .FirstOrDefault();
        }
        else if (siteLayouts.Count > 1)
        {
            previous = siteLayouts
                .OrderByDescending(l => l.UpdatedAt)
                .ThenByDescending(l => l.Version)
                .FirstOrDefault();
        }

        if (previous is null)
        {
            throw new ValidationException("No previous wall layout version exists for this site to roll back to.");
        }

        foreach (var item in siteLayouts)
        {
            item.IsPublished = item.Id == previous.Id;
        }

        previous.UpdatedBy = actingUserId;
        previous.UpdatedAt = now;

        auditService.Stage(
            actingUserId,
            "wall.layout_rolled_back",
            "WallLayout",
            previous.Id.ToString(),
            new
            {
                siteId = site.Id,
                restoredLayoutId = previous.Id,
                restoredName = previous.Name,
                restoredVersion = previous.Version,
                replacedLayoutId = currentPublished?.Id,
                replacedVersion = currentPublished?.Version
            });

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var actorUser = await dbContext.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == actingUserId, cancellationToken);

        if (actorUser is not null)
        {
            previous.UpdatedByUser = actorUser;
        }

        return new WallRollbackResultDto(
            PublishedLayout: MapLayoutDto(previous),
            ReplacedLayout: currentPublished is null ? null : MapLayoutDto(currentPublished),
            Message: $"Rolled back to '{previous.Name}' (v{previous.Version}).");
    }

    private async Task<List<WallCriticalAlertDto>> LoadSanitizedCriticalAlertsAsync(
        IReadOnlyCollection<Guid> siteIds,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var rawAlerts = await dbContext.Incidents
            .Include(i => i.Site)
            .Include(i => i.Asset)
            .Where(i =>
                siteIds.Contains(i.SiteId) &&
                i.Severity == IncidentSeverity.Critical &&
                i.AcknowledgedAt == null &&
                i.Status != IncidentStatus.Resolved &&
                i.Status != IncidentStatus.Closed)
            .OrderByDescending(i => i.CreatedAt)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        return rawAlerts.Select(i => new WallCriticalAlertDto(
            Id: i.Id,
            SiteId: i.SiteId,
            SiteName: i.Site.Name,
            AssetId: i.AssetId,
            AssetName: i.Asset?.Name,
            AssetSourceIdentifier: i.Asset?.SourceIdentifier,
            Title: i.Title,
            Severity: i.Severity,
            Status: i.Status,
            AckDueAt: i.AckDueAt,
            CreatedAt: i.CreatedAt,
            IsOverdueAck: i.AckDueAt.HasValue && i.AckDueAt.Value < now)).ToList();
    }

    private static string ValidateOrBuildConfigJson(
        string? rawConfigJson,
        WallLayoutType layoutType,
        int idleTimeoutSeconds)
    {
        if (!string.IsNullOrWhiteSpace(rawConfigJson))
        {
            try
            {
                using var parsed = JsonDocument.Parse(rawConfigJson);
                if (parsed.RootElement.ValueKind != JsonValueKind.Object)
                {
                    throw new ValidationException("Layout configJson must be a JSON object.");
                }
                return parsed.RootElement.GetRawText();
            }
            catch (JsonException)
            {
                throw new ValidationException("Layout configJson must contain valid JSON.");
            }
        }

        var defaultPanels = layoutType switch
        {
            WallLayoutType.CCTV => new object[]
            {
                new { id = "cctv-wall", type = "CCTV", title = "16-Channel Surveillance Wall", span = 12 }
            },
            WallLayoutType.Fleet => new object[]
            {
                new { id = "fleet-map", type = "Fleet", title = "Live Stockyard Fleet Telemetry", span = 12 }
            },
            WallLayoutType.Dispatch => new object[]
            {
                new { id = "dispatch-kpi", type = "Dispatch", title = "Dispatch & Weighbridge Summary", span = 12 }
            },
            _ => new object[]
            {
                new { id = "cctv-wall", type = "CCTV", title = "Surveillance Grid", span = 6 },
                new { id = "fleet-map", type = "Fleet", title = "Fleet Telemetry", span = 3 },
                new { id = "dispatch-kpi", type = "Dispatch", title = "Dispatch & Weighbridge", span = 3 }
            }
        };

        return JsonSerializer.Serialize(new
        {
            gridColumns = 12,
            idleCycleSeconds = idleTimeoutSeconds,
            panels = defaultPanels
        });
    }

    private static string GetLiveVehicleKey(Way4TrackVehicleDto vehicle) =>
        $"way4track:{vehicle.VehicleNo}:{vehicle.Imei}";

    private static Guid CreateDeterministicGuid(string key)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(key));
        return new Guid(hash.AsSpan(0, 16));
    }

    private static WallLayoutDto MapLayoutDto(WallLayout layout, bool sanitizeAuthor = false) => new(
        Id: layout.Id,
        SiteId: layout.SiteId,
        SiteName: layout.Site.Name,
        Name: layout.Name,
        LayoutType: layout.LayoutType,
        ConfigJson: layout.ConfigJson,
        Version: layout.Version,
        IsPublished: layout.IsPublished,
        IdleTimeoutSeconds: layout.IdleTimeoutSeconds,
        UpdatedBy: sanitizeAuthor ? null : layout.UpdatedBy,
        UpdatedByName: sanitizeAuthor ? null : (layout.UpdatedByUser?.FullName ?? "System"),
        UpdatedAt: layout.UpdatedAt);
}
