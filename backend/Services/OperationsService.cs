using BuddyCommand.Api.Data;
using BuddyCommand.Api.DTOs.Operations;
using BuddyCommand.Api.Exceptions;
using BuddyCommand.Api.Models;
using BuddyCommand.Api.Options;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace BuddyCommand.Api.Services;

public interface IOperationsService
{
    Task<CctvChannelsResponseDto> GetCctvChannelsAsync(
        Guid userId,
        Guid? siteId,
        AssetStatus? status,
        string? search,
        CancellationToken cancellationToken = default);

    Task<CctvStreamSessionDto> RequestCctvStreamSessionAsync(
        Guid channelId,
        Guid actingUserId,
        CancellationToken cancellationToken = default);

    Task<CctvChannelDto> RunCctvHealthCheckAsync(
        Guid channelId,
        CctvHealthCheckRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default);

    Task<FleetTripsResponseDto> GetFleetTripsAsync(
        Guid userId,
        Guid? siteId,
        LoadStatus? loadStatus,
        bool staleOnly,
        string? search,
        CancellationToken cancellationToken = default);

    Task<FleetTripDto> CreateFleetTripAsync(
        CreateFleetTripRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default);

    Task<FleetTripDto> UpdateFleetTripAsync(
        Guid tripId,
        UpdateFleetTripRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default);

    Task<GpsFixResultDto> RecordGpsFixAsync(
        Guid tripId,
        RecordGpsFixRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default);

    Task<LiveFleetResponseDto> GetLiveFleetAsync(
        Guid userId,
        string? status,
        bool staleOnly,
        string? search,
        CancellationToken cancellationToken = default);

    Task<LiveFleetResponseDto> RefreshLiveFleetAsync(
        Guid actingUserId,
        CancellationToken cancellationToken = default);

    Task<DashboardsCatalogueResponseDto> GetDashboardsAsync(
        Guid userId,
        Guid? siteId,
        string? search,
        CancellationToken cancellationToken = default);

    Task<DashboardReportDto> RunDashboardRefreshCheckAsync(
        Guid assetId,
        DashboardRefreshCheckRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default);
}

public class OperationsService(
    AppDbContext dbContext,
    IAuditService auditService,
    IOptions<OperationsOptions> operationsOptionsAccessor,
    IOptions<MediaGatewayOptions> mediaGatewayOptionsAccessor,
    IOptions<Way4TrackOptions> way4TrackOptionsAccessor,
    IWay4TrackLiveStore way4TrackLiveStore,
    IWay4TrackSyncService way4TrackSyncService) : IOperationsService
{
    private readonly OperationsOptions _operationsOptions = operationsOptionsAccessor.Value;
    private readonly MediaGatewayOptions _mediaGatewayOptions = mediaGatewayOptionsAccessor.Value;
    private readonly Way4TrackOptions _way4TrackOptions = way4TrackOptionsAccessor.Value;

    public async Task<CctvChannelsResponseDto> GetCctvChannelsAsync(
        Guid userId,
        Guid? siteId,
        AssetStatus? status,
        string? search,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var threshold = _operationsOptions.StaleSourceThresholdMinutes;
        var (hasGlobal, permittedSiteIds, sites) = await LoadPermittedSitesAsync(userId, now, cancellationToken);

        EnsureRequestedSitePermitted(siteId, hasGlobal, permittedSiteIds);

        var assetsQuery = dbContext.Assets
            .Include(a => a.Site)
            .Where(a =>
                a.Site.IsActive &&
                (a.AssetType == AssetType.CCTV_Channel || a.AssetType == AssetType.Recorder))
            .AsNoTracking();

        if (!hasGlobal)
        {
            assetsQuery = assetsQuery.Where(a => permittedSiteIds.Contains(a.SiteId));
        }

        if (siteId.HasValue)
        {
            assetsQuery = assetsQuery.Where(a => a.SiteId == siteId.Value);
        }

        var allCctvAssets = await assetsQuery
            .OrderBy(a => a.Site.Name)
            .ThenBy(a => a.SourceIdentifier)
            .ToListAsync(cancellationToken);

        var recordersBySite = allCctvAssets
            .Where(a => a.AssetType == AssetType.Recorder)
            .GroupBy(a => a.SiteId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var mappedRecorders = allCctvAssets
            .Where(a => a.AssetType == AssetType.Recorder)
            .Select(r =>
            {
                var (age, isStale) = UserAccessHelper.EvaluateFreshness(
                    r.LastHeartbeat ?? r.LastValidDataAt, now, threshold, treatMissingAsStale: true);
                return new CctvRecorderDto(
                    Id: r.Id,
                    SiteId: r.SiteId,
                    SiteName: r.Site.Name,
                    Name: r.Name,
                    SourceIdentifier: r.SourceIdentifier,
                    Status: r.Status,
                    LastHeartbeat: r.LastHeartbeat,
                    LastValidDataAt: r.LastValidDataAt,
                    HeartbeatAgeMinutes: age,
                    IsStale: isStale,
                    OwnerName: r.OwnerName,
                    SupportContact: r.SupportContact);
            })
            .ToList();

        var allChannels = allCctvAssets
            .Where(a => a.AssetType == AssetType.CCTV_Channel)
            .Select(c => MapCctvChannelDto(c, recordersBySite, now, threshold))
            .ToList();

        IEnumerable<CctvChannelDto> filteredChannels = allChannels;

        if (status.HasValue)
        {
            filteredChannels = filteredChannels.Where(c => c.Status == status.Value);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            filteredChannels = filteredChannels.Where(c =>
                c.Name.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                c.SourceIdentifier.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                c.SiteName.Contains(term, StringComparison.OrdinalIgnoreCase));
        }

        var filteredList = filteredChannels.ToList();

        var summary = new CctvSummaryDto(
            TotalChannels: allChannels.Count,
            OnlineChannels: allChannels.Count(c => c.Status == AssetStatus.Online),
            DegradedOrOfflineChannels: allChannels.Count(c => c.Status != AssetStatus.Online),
            StaleChannels: allChannels.Count(c => c.IsStale),
            RecorderCount: mappedRecorders.Count);

        return new CctvChannelsResponseDto(
            EvaluatedAtUtc: now,
            StaleThresholdMinutes: threshold,
            Sites: sites,
            Summary: summary,
            Recorders: mappedRecorders,
            Channels: filteredList);
    }

    public async Task<CctvStreamSessionDto> RequestCctvStreamSessionAsync(
        Guid channelId,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var (hasGlobal, permittedSiteIds, _) = await LoadPermittedSitesAsync(actingUserId, now, cancellationToken);

        var channel = await dbContext.Assets
            .Include(a => a.Site)
            .FirstOrDefaultAsync(a => a.Id == channelId && a.AssetType == AssetType.CCTV_Channel, cancellationToken)
            ?? throw new NotFoundException("CCTV channel not found.");

        EnsureAssetSitePermitted(channel.SiteId, hasGlobal, permittedSiteIds);

        var sessionId = Guid.NewGuid();
        var expiresAt = now.AddMinutes(15);
        var (gatewayStatus, whepUrl) = _mediaGatewayOptions.ResolveEndpoint(channel.SourceIdentifier);
        var message = whepUrl is not null
            ? "Media Gateway Ready — WHEP WebRTC stream endpoint issued and recorded in audit log."
            : "Media Gateway Awaiting Live Stream Connection — session token issued and recorded in audit log.";

        auditService.Stage(
            actingUserId,
            "cctv.stream_session_requested",
            "Asset",
            channel.Id.ToString(),
            new
            {
                sessionId,
                channel.SiteId,
                channel.SourceIdentifier,
                channel.Name,
                gatewayStatus,
                whepUrl,
                expiresAt
            });

        await dbContext.SaveChangesAsync(cancellationToken);

        return new CctvStreamSessionDto(
            SessionId: sessionId,
            ChannelId: channel.Id,
            SiteId: channel.SiteId,
            SiteName: channel.Site.Name,
            ChannelName: channel.Name,
            SourceIdentifier: channel.SourceIdentifier,
            ChannelStatus: channel.Status,
            GatewayStatus: gatewayStatus,
            WhepUrl: whepUrl,
            Message: message,
            IssuedAt: now,
            ExpiresAt: expiresAt);
    }

    public async Task<CctvChannelDto> RunCctvHealthCheckAsync(
        Guid channelId,
        CctvHealthCheckRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var threshold = _operationsOptions.StaleSourceThresholdMinutes;
        var (hasGlobal, permittedSiteIds, _) = await LoadPermittedSitesAsync(actingUserId, now, cancellationToken);

        var channel = await dbContext.Assets
            .Include(a => a.Site)
            .FirstOrDefaultAsync(a => a.Id == channelId && a.AssetType == AssetType.CCTV_Channel, cancellationToken)
            ?? throw new NotFoundException("CCTV channel not found.");

        EnsureAssetSitePermitted(channel.SiteId, hasGlobal, permittedSiteIds);

        var previousStatus = channel.Status;
        if (request.Status.HasValue)
        {
            channel.Status = request.Status.Value;
        }

        channel.LastHeartbeat = now;
        channel.LastValidDataAt = now;

        auditService.Stage(
            actingUserId,
            "cctv.health_checked",
            "Asset",
            channel.Id.ToString(),
            new
            {
                channel.SiteId,
                channel.SourceIdentifier,
                previousStatus = previousStatus.ToString(),
                newStatus = channel.Status.ToString(),
                note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim(),
                checkedAt = now
            });

        await dbContext.SaveChangesAsync(cancellationToken);

        var siteRecorders = await dbContext.Assets
            .Where(a => a.SiteId == channel.SiteId && a.AssetType == AssetType.Recorder)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var recorderMap = new Dictionary<Guid, List<Asset>> { [channel.SiteId] = siteRecorders };
        return MapCctvChannelDto(channel, recorderMap, DateTimeOffset.UtcNow, threshold);
    }

    public async Task<FleetTripsResponseDto> GetFleetTripsAsync(
        Guid userId,
        Guid? siteId,
        LoadStatus? loadStatus,
        bool staleOnly,
        string? search,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var threshold = _operationsOptions.StaleSourceThresholdMinutes;
        var (hasGlobal, permittedSiteIds, sites) = await LoadPermittedSitesAsync(userId, now, cancellationToken);

        EnsureRequestedSitePermitted(siteId, hasGlobal, permittedSiteIds);

        var tripsQuery = dbContext.VehiclesTrips
            .Include(t => t.Site)
            .Include(t => t.Asset)
            .Where(t => t.Site.IsActive)
            .AsNoTracking();

        var vehicleAssetsQuery = dbContext.Assets
            .Where(a => a.AssetType == AssetType.Vehicle && a.Site.IsActive)
            .AsNoTracking();

        if (!hasGlobal)
        {
            tripsQuery = tripsQuery.Where(t => permittedSiteIds.Contains(t.SiteId));
            vehicleAssetsQuery = vehicleAssetsQuery.Where(a => permittedSiteIds.Contains(a.SiteId));
        }

        if (siteId.HasValue)
        {
            tripsQuery = tripsQuery.Where(t => t.SiteId == siteId.Value);
            vehicleAssetsQuery = vehicleAssetsQuery.Where(a => a.SiteId == siteId.Value);
        }

        var rawTrips = await tripsQuery
            .OrderBy(t => t.VehicleNumber)
            .ThenBy(t => t.TripReference)
            .ToListAsync(cancellationToken);

        var vehicleAssets = await vehicleAssetsQuery
            .OrderBy(a => a.Name)
            .Select(a => new FleetVehicleAssetOptionDto(
                a.Id,
                a.SiteId,
                a.Name,
                a.SourceIdentifier,
                a.Status))
            .ToListAsync(cancellationToken);

        var allMapped = rawTrips
            .Select(t => MapFleetTripDto(t, now, threshold))
            .ToList();

        var summary = new FleetSummaryDto(
            TotalTrips: allMapped.Count,
            LoadedCount: allMapped.Count(t => t.LoadStatus == LoadStatus.Loaded),
            EmptyCount: allMapped.Count(t => t.LoadStatus == LoadStatus.Empty),
            UnknownLoadCount: allMapped.Count(t => t.LoadStatus == LoadStatus.Unknown),
            StaleTrackersCount: allMapped.Count(t => t.IsStale));

        IEnumerable<FleetTripDto> filtered = allMapped;

        if (loadStatus.HasValue)
        {
            filtered = filtered.Where(t => t.LoadStatus == loadStatus.Value);
        }

        if (staleOnly)
        {
            filtered = filtered.Where(t => t.IsStale);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            filtered = filtered.Where(t =>
                t.VehicleNumber.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                t.TrackerId.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                t.TripReference.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                (t.AssetName?.Contains(term, StringComparison.OrdinalIgnoreCase) ?? false));
        }

        return new FleetTripsResponseDto(
            EvaluatedAtUtc: now,
            StaleThresholdMinutes: threshold,
            Sites: sites,
            VehicleAssets: vehicleAssets,
            Summary: summary,
            Trips: filtered.ToList());
    }

    public async Task<FleetTripDto> CreateFleetTripAsync(
        CreateFleetTripRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.VehicleNumber) ||
            string.IsNullOrWhiteSpace(request.TrackerId) ||
            string.IsNullOrWhiteSpace(request.TripReference))
        {
            throw new ValidationException("Vehicle number, tracker ID, and trip reference are required.");
        }

        if (request.DwellMinutes < 0)
        {
            throw new ValidationException("Dwell minutes cannot be negative.");
        }

        ValidateCoordinatesIfProvided(request.LastLat, request.LastLng);

        var now = DateTimeOffset.UtcNow;
        var threshold = _operationsOptions.StaleSourceThresholdMinutes;
        var (hasGlobal, permittedSiteIds, _) = await LoadPermittedSitesAsync(actingUserId, now, cancellationToken);

        var site = await dbContext.Sites
            .FirstOrDefaultAsync(s => s.Id == request.SiteId && s.IsActive, cancellationToken)
            ?? throw new NotFoundException("Active site not found.");

        EnsureAssetSitePermitted(site.Id, hasGlobal, permittedSiteIds);

        Asset? asset = null;
        if (request.AssetId.HasValue)
        {
            asset = await dbContext.Assets
                .FirstOrDefaultAsync(a => a.Id == request.AssetId.Value, cancellationToken)
                ?? throw new NotFoundException("Linked vehicle asset not found.");

            if (asset.AssetType != AssetType.Vehicle || asset.SiteId != site.Id)
            {
                throw new ValidationException("Linked asset must be a Vehicle belonging to the selected site.");
            }
        }

        var vehicleNumber = request.VehicleNumber.Trim().ToUpperInvariant();
        var trackerId = request.TrackerId.Trim();
        var tripReference = request.TripReference.Trim();

        var duplicate = await dbContext.VehiclesTrips
            .AnyAsync(t =>
                t.VehicleNumber.ToLower() == vehicleNumber.ToLower() &&
                t.TripReference.ToLower() == tripReference.ToLower(), cancellationToken);

        if (duplicate)
        {
            throw new ConflictException($"Trip '{tripReference}' for vehicle '{vehicleNumber}' already exists.");
        }

        DateTimeOffset? initialGpsAt = request.LastGpsAt?.ToUniversalTime();
        if (request.LastLat.HasValue && request.LastLng.HasValue && !initialGpsAt.HasValue)
        {
            initialGpsAt = now;
        }

        var trip = new VehicleTrip
        {
            Id = Guid.NewGuid(),
            AssetId = asset?.Id,
            SiteId = site.Id,
            VehicleNumber = vehicleNumber,
            TrackerId = trackerId,
            TripReference = tripReference,
            LastLat = request.LastLat,
            LastLng = request.LastLng,
            LastGpsAt = initialGpsAt,
            LoadStatus = request.LoadStatus,
            Eta = request.Eta?.ToUniversalTime(),
            DwellMinutes = request.DwellMinutes
        };

        dbContext.VehiclesTrips.Add(trip);

        if (asset is not null && initialGpsAt.HasValue)
        {
            UpdateAssetTimestampsIfNewer(asset, initialGpsAt.Value);
        }

        auditService.Stage(
            actingUserId,
            "fleet.trip_created",
            "VehicleTrip",
            trip.Id.ToString(),
            new
            {
                trip.SiteId,
                trip.VehicleNumber,
                trip.TrackerId,
                trip.TripReference,
                loadStatus = trip.LoadStatus.ToString(),
                trip.DwellMinutes
            });

        await dbContext.SaveChangesAsync(cancellationToken);

        var loaded = await dbContext.VehiclesTrips
            .Include(t => t.Site)
            .Include(t => t.Asset)
            .AsNoTracking()
            .FirstAsync(t => t.Id == trip.Id, cancellationToken);

        return MapFleetTripDto(loaded, DateTimeOffset.UtcNow, threshold);
    }

    public async Task<FleetTripDto> UpdateFleetTripAsync(
        Guid tripId,
        UpdateFleetTripRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var threshold = _operationsOptions.StaleSourceThresholdMinutes;
        var (hasGlobal, permittedSiteIds, _) = await LoadPermittedSitesAsync(actingUserId, now, cancellationToken);

        var trip = await dbContext.VehiclesTrips
            .Include(t => t.Site)
            .Include(t => t.Asset)
            .FirstOrDefaultAsync(t => t.Id == tripId, cancellationToken)
            ?? throw new NotFoundException("Vehicle trip not found.");

        EnsureAssetSitePermitted(trip.SiteId, hasGlobal, permittedSiteIds);

        var targetSiteId = request.SiteId ?? trip.SiteId;
        if (targetSiteId != trip.SiteId)
        {
            var newSite = await dbContext.Sites
                .FirstOrDefaultAsync(s => s.Id == targetSiteId && s.IsActive, cancellationToken)
                ?? throw new NotFoundException("Target active site not found.");

            EnsureAssetSitePermitted(newSite.Id, hasGlobal, permittedSiteIds);
            trip.SiteId = newSite.Id;
            trip.Site = newSite;
        }

        if (request.ClearAssetLink)
        {
            trip.AssetId = null;
            trip.Asset = null;
        }
        else if (request.AssetId.HasValue)
        {
            var asset = await dbContext.Assets
                .FirstOrDefaultAsync(a => a.Id == request.AssetId.Value, cancellationToken)
                ?? throw new NotFoundException("Linked vehicle asset not found.");

            if (asset.AssetType != AssetType.Vehicle || asset.SiteId != targetSiteId)
            {
                throw new ValidationException("Linked asset must be a Vehicle belonging to the trip's site.");
            }

            trip.AssetId = asset.Id;
            trip.Asset = asset;
        }

        var nextVehicleNumber = !string.IsNullOrWhiteSpace(request.VehicleNumber)
            ? request.VehicleNumber.Trim().ToUpperInvariant()
            : trip.VehicleNumber;

        var nextTripRef = !string.IsNullOrWhiteSpace(request.TripReference)
            ? request.TripReference.Trim()
            : trip.TripReference;

        if (!string.Equals(nextVehicleNumber, trip.VehicleNumber, StringComparison.OrdinalIgnoreCase) ||
            !string.Equals(nextTripRef, trip.TripReference, StringComparison.OrdinalIgnoreCase))
        {
            var duplicate = await dbContext.VehiclesTrips
                .AnyAsync(t =>
                    t.Id != trip.Id &&
                    t.VehicleNumber.ToLower() == nextVehicleNumber.ToLower() &&
                    t.TripReference.ToLower() == nextTripRef.ToLower(), cancellationToken);

            if (duplicate)
            {
                throw new ConflictException($"Trip '{nextTripRef}' for vehicle '{nextVehicleNumber}' already exists.");
            }
        }

        trip.VehicleNumber = nextVehicleNumber;
        trip.TripReference = nextTripRef;

        if (!string.IsNullOrWhiteSpace(request.TrackerId))
        {
            trip.TrackerId = request.TrackerId.Trim();
        }

        if (request.LoadStatus.HasValue)
        {
            trip.LoadStatus = request.LoadStatus.Value;
        }

        if (request.ClearEta)
        {
            trip.Eta = null;
        }
        else if (request.Eta.HasValue)
        {
            trip.Eta = request.Eta.Value.ToUniversalTime();
        }

        if (request.DwellMinutes.HasValue)
        {
            if (request.DwellMinutes.Value < 0)
            {
                throw new ValidationException("Dwell minutes cannot be negative.");
            }
            trip.DwellMinutes = request.DwellMinutes.Value;
        }

        auditService.Stage(
            actingUserId,
            "fleet.trip_updated",
            "VehicleTrip",
            trip.Id.ToString(),
            new
            {
                trip.SiteId,
                trip.VehicleNumber,
                trip.TrackerId,
                trip.TripReference,
                loadStatus = trip.LoadStatus.ToString(),
                trip.DwellMinutes,
                trip.Eta
            });

        await dbContext.SaveChangesAsync(cancellationToken);

        return MapFleetTripDto(trip, DateTimeOffset.UtcNow, threshold);
    }

    public async Task<GpsFixResultDto> RecordGpsFixAsync(
        Guid tripId,
        RecordGpsFixRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        if (request.Lat < -90m || request.Lat > 90m)
        {
            throw new ValidationException("Latitude must be between -90 and 90 degrees.");
        }

        if (request.Lng < -180m || request.Lng > 180m)
        {
            throw new ValidationException("Longitude must be between -180 and 180 degrees.");
        }

        if (request.DwellMinutes is < 0)
        {
            throw new ValidationException("Dwell minutes cannot be negative.");
        }

        var now = DateTimeOffset.UtcNow;
        var threshold = _operationsOptions.StaleSourceThresholdMinutes;
        var (hasGlobal, permittedSiteIds, _) = await LoadPermittedSitesAsync(actingUserId, now, cancellationToken);

        var trip = await dbContext.VehiclesTrips
            .Include(t => t.Site)
            .Include(t => t.Asset)
            .FirstOrDefaultAsync(t => t.Id == tripId, cancellationToken)
            ?? throw new NotFoundException("Vehicle trip not found.");

        EnsureAssetSitePermitted(trip.SiteId, hasGlobal, permittedSiteIds);

        var observedAt = (request.ObservedAt ?? now).ToUniversalTime();

        // TRIP-04 Late GPS protection: never move the live marker backwards.
        if (trip.LastGpsAt.HasValue && observedAt < trip.LastGpsAt.Value)
        {
            var reason =
                $"Ignored out-of-order GPS fix ({observedAt:u}) because it precedes stored LastGpsAt ({trip.LastGpsAt.Value:u}).";

            auditService.Stage(
                actingUserId,
                "fleet.gps_fix_ignored_late",
                "VehicleTrip",
                trip.Id.ToString(),
                new
                {
                    incomingLat = request.Lat,
                    incomingLng = request.Lng,
                    observedAt,
                    storedLastGpsAt = trip.LastGpsAt.Value
                });

            await dbContext.SaveChangesAsync(cancellationToken);

            return new GpsFixResultDto(
                Trip: MapFleetTripDto(trip, now, threshold),
                IgnoredAsLateFix: true,
                Reason: reason);
        }

        trip.LastLat = request.Lat;
        trip.LastLng = request.Lng;
        trip.LastGpsAt = observedAt;

        if (request.LoadStatus.HasValue)
        {
            trip.LoadStatus = request.LoadStatus.Value;
        }

        if (request.DwellMinutes.HasValue)
        {
            trip.DwellMinutes = request.DwellMinutes.Value;
        }

        if (trip.Asset is not null)
        {
            UpdateAssetTimestampsIfNewer(trip.Asset, observedAt);
        }

        auditService.Stage(
            actingUserId,
            "fleet.gps_fix_recorded",
            "VehicleTrip",
            trip.Id.ToString(),
            new
            {
                trip.VehicleNumber,
                trip.TrackerId,
                trip.LastLat,
                trip.LastLng,
                trip.LastGpsAt,
                loadStatus = trip.LoadStatus.ToString(),
                trip.DwellMinutes
            });

        await dbContext.SaveChangesAsync(cancellationToken);

        return new GpsFixResultDto(
            Trip: MapFleetTripDto(trip, DateTimeOffset.UtcNow, threshold),
            IgnoredAsLateFix: false,
            Reason: null);
    }

    public async Task<LiveFleetResponseDto> GetLiveFleetAsync(
        Guid userId,
        string? status,
        bool staleOnly,
        string? search,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var threshold = _operationsOptions.StaleSourceThresholdMinutes;
        var pollSeconds = _way4TrackOptions.GetEffectivePollIntervalSeconds();
        var (hasGlobal, permittedSiteIds) =
            await UserAccessHelper.ResolveOperationalSiteScopeAsync(dbContext, userId, now, cancellationToken);

        return way4TrackLiveStore.GetSnapshot(
            now,
            threshold,
            pollSeconds,
            hasGlobal,
            permittedSiteIds,
            status,
            staleOnly,
            search);
    }

    public async Task<LiveFleetResponseDto> RefreshLiveFleetAsync(
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var threshold = _operationsOptions.StaleSourceThresholdMinutes;
        var pollSeconds = _way4TrackOptions.GetEffectivePollIntervalSeconds();
        var (hasGlobal, permittedSiteIds) =
            await UserAccessHelper.ResolveOperationalSiteScopeAsync(dbContext, actingUserId, now, cancellationToken);

        var syncResult = await way4TrackSyncService.SyncOnceAsync(cancellationToken);
        var snapshot = way4TrackLiveStore.GetSnapshot(
            DateTimeOffset.UtcNow,
            threshold,
            pollSeconds,
            hasGlobal,
            permittedSiteIds);

        auditService.Stage(
            actingUserId,
            "fleet.way4track_live_refreshed",
            "Integration",
            "way4track",
            new
            {
                projectId = _way4TrackOptions.ProjectId,
                syncSuccess = syncResult.Success,
                providerStatus = snapshot.ProviderStatus,
                vehicleCount = snapshot.VehicleCount
            });

        await dbContext.SaveChangesAsync(cancellationToken);
        return snapshot;
    }

    public async Task<DashboardsCatalogueResponseDto> GetDashboardsAsync(
        Guid userId,
        Guid? siteId,
        string? search,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var threshold = _operationsOptions.StaleSourceThresholdMinutes;
        var (hasGlobal, permittedSiteIds, sites) = await LoadPermittedSitesAsync(userId, now, cancellationToken);

        EnsureRequestedSitePermitted(siteId, hasGlobal, permittedSiteIds);

        var query = dbContext.Assets
            .Include(a => a.Site)
            .Where(a => a.Site.IsActive && a.AssetType == AssetType.Dashboard_Report)
            .AsNoTracking();

        if (!hasGlobal)
        {
            query = query.Where(a => permittedSiteIds.Contains(a.SiteId));
        }

        if (siteId.HasValue)
        {
            query = query.Where(a => a.SiteId == siteId.Value);
        }

        var reports = await query
            .OrderBy(a => a.Site.Name)
            .ThenBy(a => a.Name)
            .ToListAsync(cancellationToken);

        var mappedAll = reports
            .Select(r => MapDashboardReportDto(r, now, threshold))
            .ToList();

        var summary = new DashboardsSummaryDto(
            TotalReports: mappedAll.Count,
            OnlineReports: mappedAll.Count(r => r.Status == AssetStatus.Online),
            DegradedOrOfflineReports: mappedAll.Count(r => r.Status != AssetStatus.Online),
            StaleReports: mappedAll.Count(r => r.IsStale));

        IEnumerable<DashboardReportDto> filtered = mappedAll;

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            filtered = filtered.Where(r =>
                r.Name.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                r.SourceIdentifier.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                r.OwnerName.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                r.SiteName.Contains(term, StringComparison.OrdinalIgnoreCase));
        }

        return new DashboardsCatalogueResponseDto(
            EvaluatedAtUtc: now,
            StaleThresholdMinutes: threshold,
            Sites: sites,
            Summary: summary,
            Reports: filtered.ToList());
    }

    public async Task<DashboardReportDto> RunDashboardRefreshCheckAsync(
        Guid assetId,
        DashboardRefreshCheckRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var threshold = _operationsOptions.StaleSourceThresholdMinutes;
        var (hasGlobal, permittedSiteIds, _) = await LoadPermittedSitesAsync(actingUserId, now, cancellationToken);

        var report = await dbContext.Assets
            .Include(a => a.Site)
            .FirstOrDefaultAsync(a => a.Id == assetId && a.AssetType == AssetType.Dashboard_Report, cancellationToken)
            ?? throw new NotFoundException("Dashboard report asset not found.");

        EnsureAssetSitePermitted(report.SiteId, hasGlobal, permittedSiteIds);

        var previousStatus = report.Status;
        if (request.Status.HasValue)
        {
            report.Status = request.Status.Value;
        }

        report.LastHeartbeat = now;
        report.LastValidDataAt = now;

        auditService.Stage(
            actingUserId,
            "dashboard.refresh_verified",
            "Asset",
            report.Id.ToString(),
            new
            {
                report.SiteId,
                report.SourceIdentifier,
                previousStatus = previousStatus.ToString(),
                newStatus = report.Status.ToString(),
                note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim(),
                verifiedAt = now
            });

        await dbContext.SaveChangesAsync(cancellationToken);

        return MapDashboardReportDto(report, DateTimeOffset.UtcNow, threshold);
    }

    private async Task<(bool HasGlobal, HashSet<Guid> PermittedSiteIds, IReadOnlyList<OperationsSiteOptionDto> Sites)> LoadPermittedSitesAsync(
        Guid userId,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var (hasGlobal, permittedSiteIds) =
            await UserAccessHelper.ResolveOperationalSiteScopeAsync(dbContext, userId, now, cancellationToken);

        var sitesQuery = dbContext.Sites
            .Where(s => s.IsActive)
            .AsNoTracking();

        if (!hasGlobal)
        {
            sitesQuery = sitesQuery.Where(s => permittedSiteIds.Contains(s.Id));
        }

        var sites = await sitesQuery
            .OrderBy(s => s.Name)
            .Select(s => new OperationsSiteOptionDto(s.Id, s.Name, s.SiteType))
            .ToListAsync(cancellationToken);

        return (hasGlobal, permittedSiteIds, sites);
    }

    private static void EnsureRequestedSitePermitted(
        Guid? requestedSiteId,
        bool hasGlobal,
        HashSet<Guid> permittedSiteIds)
    {
        if (requestedSiteId.HasValue && !hasGlobal && !permittedSiteIds.Contains(requestedSiteId.Value))
        {
            throw new ForbiddenException("You do not have access to the requested site.");
        }
    }

    private static void EnsureAssetSitePermitted(
        Guid assetSiteId,
        bool hasGlobal,
        HashSet<Guid> permittedSiteIds)
    {
        if (!hasGlobal && !permittedSiteIds.Contains(assetSiteId))
        {
            throw new ForbiddenException("You do not have site permission for this operational resource.");
        }
    }

    private static void ValidateCoordinatesIfProvided(decimal? lat, decimal? lng)
    {
        if (lat.HasValue != lng.HasValue)
        {
            throw new ValidationException("Both latitude and longitude must be provided together.");
        }

        if (lat is < -90m or > 90m)
        {
            throw new ValidationException("Latitude must be between -90 and 90 degrees.");
        }

        if (lng is < -180m or > 180m)
        {
            throw new ValidationException("Longitude must be between -180 and 180 degrees.");
        }
    }

    private static void UpdateAssetTimestampsIfNewer(Asset asset, DateTimeOffset observedAt)
    {
        if (!asset.LastValidDataAt.HasValue || observedAt > asset.LastValidDataAt.Value)
        {
            asset.LastValidDataAt = observedAt;
        }

        if (!asset.LastHeartbeat.HasValue || observedAt > asset.LastHeartbeat.Value)
        {
            asset.LastHeartbeat = observedAt;
        }
    }

    private CctvChannelDto MapCctvChannelDto(
        Asset channel,
        IReadOnlyDictionary<Guid, List<Asset>> recordersBySite,
        DateTimeOffset now,
        int thresholdMinutes)
    {
        var referenceTimestamp = channel.LastHeartbeat ?? channel.LastValidDataAt;
        var (ageMinutes, isStale) = UserAccessHelper.EvaluateFreshness(
            referenceTimestamp, now, thresholdMinutes, treatMissingAsStale: true);
        var (gatewayStatus, whepUrl) = _mediaGatewayOptions.ResolveEndpoint(channel.SourceIdentifier);

        string? recorderName = null;
        string? recorderIdentifier = null;
        if (recordersBySite.TryGetValue(channel.SiteId, out var siteRecorders) && siteRecorders.Count == 1)
        {
            recorderName = siteRecorders[0].Name;
            recorderIdentifier = siteRecorders[0].SourceIdentifier;
        }

        return new CctvChannelDto(
            Id: channel.Id,
            SiteId: channel.SiteId,
            SiteName: channel.Site.Name,
            Name: channel.Name,
            SourceIdentifier: channel.SourceIdentifier,
            LinkedRecorderName: recorderName,
            LinkedRecorderIdentifier: recorderIdentifier,
            Status: channel.Status,
            LastHeartbeat: channel.LastHeartbeat,
            LastValidDataAt: channel.LastValidDataAt,
            HeartbeatAgeMinutes: ageMinutes,
            IsStale: isStale,
            OwnerName: channel.OwnerName,
            SupportContact: channel.SupportContact,
            GatewayStatus: gatewayStatus,
            WhepUrl: whepUrl);
    }

    private static FleetTripDto MapFleetTripDto(
        VehicleTrip trip,
        DateTimeOffset now,
        int thresholdMinutes)
    {
        var (ageMinutes, isStale) = UserAccessHelper.EvaluateFreshness(
            trip.LastGpsAt, now, thresholdMinutes, treatMissingAsStale: true);

        return new FleetTripDto(
            Id: trip.Id,
            AssetId: trip.AssetId,
            AssetName: trip.Asset?.Name,
            AssetStatus: trip.Asset?.Status,
            SiteId: trip.SiteId,
            SiteName: trip.Site.Name,
            VehicleNumber: trip.VehicleNumber,
            TrackerId: trip.TrackerId,
            TripReference: trip.TripReference,
            LastLat: trip.LastLat,
            LastLng: trip.LastLng,
            LastGpsAt: trip.LastGpsAt,
            SignalAgeMinutes: ageMinutes,
            IsStale: isStale,
            LoadStatus: trip.LoadStatus,
            Eta: trip.Eta,
            DwellMinutes: trip.DwellMinutes);
    }

    private static DashboardReportDto MapDashboardReportDto(
        Asset report,
        DateTimeOffset now,
        int thresholdMinutes)
    {
        var referenceTimestamp = report.LastValidDataAt ?? report.LastHeartbeat;
        var (ageMinutes, isStale) = UserAccessHelper.EvaluateFreshness(
            referenceTimestamp, now, thresholdMinutes, treatMissingAsStale: true);

        return new DashboardReportDto(
            Id: report.Id,
            SiteId: report.SiteId,
            SiteName: report.Site.Name,
            Name: report.Name,
            SourceIdentifier: report.SourceIdentifier,
            OwnerName: report.OwnerName,
            SupportContact: report.SupportContact,
            Status: report.Status,
            LastHeartbeat: report.LastHeartbeat,
            LastValidDataAt: report.LastValidDataAt,
            DataAgeMinutes: ageMinutes,
            IsStale: isStale);
    }
}
