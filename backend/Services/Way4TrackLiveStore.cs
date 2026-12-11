using BuddyCommand.Api.Data;
using BuddyCommand.Api.DTOs.Operations;
using BuddyCommand.Api.Models;
using BuddyCommand.Api.Options;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace BuddyCommand.Api.Services;

public interface IWay4TrackLiveStore
{
    void MarkUnconfigured();
    void RecordSuccess(IReadOnlyList<Way4TrackVehicleDto> vehicles, DateTimeOffset syncedAtUtc);
    void RecordFailure(string errorMessage, DateTimeOffset attemptedAtUtc);

    LiveFleetResponseDto GetSnapshot(
        DateTimeOffset nowUtc,
        int staleThresholdMinutes,
        int pollIntervalSeconds,
        bool hasGlobalSiteAccess = true,
        IReadOnlyCollection<Guid>? permittedSiteIds = null,
        string? statusFilter = null,
        bool staleOnly = false,
        string? search = null);
}

public class Way4TrackLiveStore(
    IOptions<Way4TrackOptions>? way4TrackOptionsAccessor = null) : IWay4TrackLiveStore
{
    private readonly object _gate = new();
    private IReadOnlyList<Way4TrackVehicleDto> _vehicles = [];
    private DateTimeOffset? _lastSyncedAtUtc;
    private string? _lastError;
    private string _providerStatus =
        way4TrackOptionsAccessor?.Value.IsConfigured == true ? "ok" : "unconfigured";

    public void MarkUnconfigured()
    {
        lock (_gate)
        {
            _providerStatus = "unconfigured";
            _lastError = "Way4Track credentials are not configured.";
        }
    }

    public void RecordSuccess(IReadOnlyList<Way4TrackVehicleDto> vehicles, DateTimeOffset syncedAtUtc)
    {
        lock (_gate)
        {
            if (vehicles.Count > 0 || _vehicles.Count == 0)
            {
                _vehicles = vehicles.ToList();
            }
            _lastSyncedAtUtc = syncedAtUtc;
            _lastError = null;
            _providerStatus = "ok";
        }
    }

    public void RecordFailure(string errorMessage, DateTimeOffset attemptedAtUtc)
    {
        lock (_gate)
        {
            _providerStatus = "degraded";
            _lastError = errorMessage;
        }
    }

    public LiveFleetResponseDto GetSnapshot(
        DateTimeOffset nowUtc,
        int staleThresholdMinutes,
        int pollIntervalSeconds,
        bool hasGlobalSiteAccess = true,
        IReadOnlyCollection<Guid>? permittedSiteIds = null,
        string? statusFilter = null,
        bool staleOnly = false,
        string? search = null)
    {
        IReadOnlyList<Way4TrackVehicleDto> snapshotVehicles;
        DateTimeOffset? lastSyncedAtUtc;
        string? lastError;
        string providerStatus;

        lock (_gate)
        {
            snapshotVehicles = _vehicles;
            lastSyncedAtUtc = _lastSyncedAtUtc;
            lastError = _lastError;
            providerStatus = _providerStatus;
        }

        var permittedSet = permittedSiteIds as HashSet<Guid> ?? (permittedSiteIds is not null ? [.. permittedSiteIds] : []);
        var evaluated = snapshotVehicles
            .Where(v =>
                !v.MatchedSiteId.HasValue ||
                hasGlobalSiteAccess ||
                permittedSet.Contains(v.MatchedSiteId.Value))
            .Select(v =>
            {
                var freshnessTimestamp = v.GpsActualTimeUtc ?? v.DeviceDatetimeUtc;
                var (ageMinutes, isSignalStale) = UserAccessHelper.EvaluateFreshness(
                    freshnessTimestamp,
                    nowUtc,
                    staleThresholdMinutes,
                    treatMissingAsStale: true);

                var syncStale = !lastSyncedAtUtc.HasValue ||
                                (nowUtc - lastSyncedAtUtc.Value).TotalMinutes > staleThresholdMinutes;

                return v with
                {
                    SignalAgeMinutes = ageMinutes,
                    IsStale = isSignalStale || (providerStatus == "degraded" && syncStale)
                };
            })
            .OrderBy(v => v.VehicleNo, StringComparer.OrdinalIgnoreCase)
            .ToList();

        var summary = new Way4TrackLiveSummaryDto(
            TotalVehicles: evaluated.Count,
            MovingCount: evaluated.Count(v => v.NormalizedStatus == "MOVING"),
            IdleCount: evaluated.Count(v => v.NormalizedStatus == "IDLE"),
            StoppedCount: evaluated.Count(v => v.NormalizedStatus == "STOP"),
            OfflineCount: evaluated.Count(v => v.NormalizedStatus == "OFFLINE"),
            StaleCount: evaluated.Count(v => v.IsStale),
            IgnitionOnCount: evaluated.Count(v => v.IgnitionOn == true));

        IEnumerable<Way4TrackVehicleDto> filtered = evaluated;

        if (!string.IsNullOrWhiteSpace(statusFilter))
        {
            var normalizedFilter = statusFilter.Trim().ToUpperInvariant();
            filtered = filtered.Where(v =>
                string.Equals(v.NormalizedStatus, normalizedFilter, StringComparison.OrdinalIgnoreCase) ||
                string.Equals(v.RawStatus, statusFilter.Trim(), StringComparison.OrdinalIgnoreCase));
        }

        if (staleOnly)
        {
            filtered = filtered.Where(v => v.IsStale);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            filtered = filtered.Where(v =>
                v.VehicleNo.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                v.Imei.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                (v.VehicleType?.Contains(term, StringComparison.OrdinalIgnoreCase) ?? false) ||
                (v.Location?.Contains(term, StringComparison.OrdinalIgnoreCase) ?? false) ||
                (v.TripReference?.Contains(term, StringComparison.OrdinalIgnoreCase) ?? false));
        }

        var filteredList = filtered.ToList();

        return new LiveFleetResponseDto(
            EvaluatedAtUtc: nowUtc,
            LastSyncedAtUtc: lastSyncedAtUtc,
            StaleThresholdMinutes: staleThresholdMinutes,
            PollIntervalSeconds: pollIntervalSeconds,
            ProviderStatus: providerStatus,
            LastError: lastError,
            VehicleCount: filteredList.Count,
            Summary: summary,
            Vehicles: filteredList);
    }
}

public interface IWay4TrackSyncService
{
    Task<Way4TrackFetchResult> SyncOnceAsync(CancellationToken cancellationToken = default);
}

public class Way4TrackSyncService : IWay4TrackSyncService, IDisposable
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly IWay4TrackClient _way4TrackClient;
    private readonly IWay4TrackLiveStore _liveStore;
    private readonly IOptions<Way4TrackOptions> _way4TrackOptionsAccessor;
    private readonly IOptions<OperationsOptions> _operationsOptionsAccessor;
    private readonly ILogger<Way4TrackSyncService> _logger;
    private readonly TimeProvider _timeProvider;
    private readonly SemaphoreSlim _syncLock = new(1, 1);
    private DateTimeOffset? _lastUpstreamSuccessUtc;

    [ActivatorUtilitiesConstructor]
    public Way4TrackSyncService(
        IServiceScopeFactory scopeFactory,
        IWay4TrackClient way4TrackClient,
        IWay4TrackLiveStore liveStore,
        IOptions<Way4TrackOptions> way4TrackOptionsAccessor,
        IOptions<OperationsOptions> operationsOptionsAccessor,
        ILogger<Way4TrackSyncService> logger)
        : this(
            scopeFactory,
            way4TrackClient,
            liveStore,
            way4TrackOptionsAccessor,
            operationsOptionsAccessor,
            logger,
            TimeProvider.System)
    {
    }

    public Way4TrackSyncService(
        IServiceScopeFactory scopeFactory,
        IWay4TrackClient way4TrackClient,
        IWay4TrackLiveStore liveStore,
        IOptions<Way4TrackOptions> way4TrackOptionsAccessor,
        IOptions<OperationsOptions> operationsOptionsAccessor,
        ILogger<Way4TrackSyncService> logger,
        TimeProvider timeProvider)
    {
        _scopeFactory = scopeFactory;
        _way4TrackClient = way4TrackClient;
        _liveStore = liveStore;
        _way4TrackOptionsAccessor = way4TrackOptionsAccessor;
        _operationsOptionsAccessor = operationsOptionsAccessor;
        _logger = logger;
        _timeProvider = timeProvider;
    }

    public async Task<Way4TrackFetchResult> SyncOnceAsync(CancellationToken cancellationToken = default)
    {
        var options = _way4TrackOptionsAccessor.Value;
        if (!options.IsConfigured)
        {
            _liveStore.MarkUnconfigured();
            return new Way4TrackFetchResult(
                Success: false,
                IsConfigured: false,
                ErrorMessage: "Way4Track GPS credentials are not configured.",
                Vehicles: []);
        }

        await _syncLock.WaitAsync(cancellationToken);
        try
        {
            var now = _timeProvider.GetUtcNow();
            var cooldownSeconds = Math.Max(0, options.MinFetchCooldownSeconds);
            var threshold = Math.Max(1, _operationsOptionsAccessor.Value.StaleSourceThresholdMinutes);
            var effectivePollSeconds = options.GetEffectivePollIntervalSeconds();

            if (cooldownSeconds > 0 && _lastUpstreamSuccessUtc.HasValue)
            {
                var elapsed = now - _lastUpstreamSuccessUtc.Value;
                if (elapsed < TimeSpan.FromSeconds(cooldownSeconds))
                {
                    var cached = _liveStore.GetSnapshot(now, threshold, effectivePollSeconds);
                    if (cached.Vehicles.Count > 0)
                    {
                        _logger.LogDebug(
                            "Skipping upstream Way4Track request within {CooldownSeconds}s cooldown ({ElapsedSeconds:F1}s elapsed); serving {VehicleCount} cached vehicle(s).",
                            cooldownSeconds,
                            elapsed.TotalSeconds,
                            cached.Vehicles.Count);

                        return new Way4TrackFetchResult(
                            Success: true,
                            IsConfigured: true,
                            ErrorMessage: null,
                            Vehicles: cached.Vehicles);
                    }
                }
            }

            var result = await _way4TrackClient.FetchLiveVehiclesAsync(cancellationToken);
            var completedAt = _timeProvider.GetUtcNow();

            if (!result.IsConfigured)
            {
                _liveStore.MarkUnconfigured();
                return result;
            }

            if (!result.Success)
            {
                _liveStore.RecordFailure(
                    result.ErrorMessage ?? "Way4Track GPS sync failed.",
                    completedAt);
                return result;
            }

            var enrichedVehicles = await SynchronizeDatabaseMatchesAsync(result.Vehicles, cancellationToken);
            _liveStore.RecordSuccess(enrichedVehicles, completedAt);
            if (enrichedVehicles.Count > 0)
            {
                _lastUpstreamSuccessUtc = completedAt;
            }

            return result with { Vehicles = enrichedVehicles };
        }
        finally
        {
            _syncLock.Release();
        }
    }

    private async Task<IReadOnlyList<Way4TrackVehicleDto>> SynchronizeDatabaseMatchesAsync(
        IReadOnlyList<Way4TrackVehicleDto> incomingVehicles,
        CancellationToken cancellationToken)
    {
        if (incomingVehicles.Count == 0)
        {
            return incomingVehicles;
        }

        try
        {
            await using var scope = _scopeFactory.CreateAsyncScope();
            var dbContext = scope.ServiceProvider.GetRequiredService<AppDbContext>();

            var trips = await dbContext.VehiclesTrips
                .Include(t => t.Site)
                .Include(t => t.Asset)
                .Where(t => t.Site.IsActive)
                .OrderByDescending(t => t.LastGpsAt)
                .ToListAsync(cancellationToken);

            var vehicleAssets = await dbContext.Assets
                .Include(a => a.Site)
                .Where(a => a.AssetType == AssetType.Vehicle && a.Site.IsActive)
                .ToListAsync(cancellationToken);

            var hasDbChanges = false;
            var enriched = new List<Way4TrackVehicleDto>(incomingVehicles.Count);

            foreach (var vehicle in incomingVehicles)
            {
                var matchedTrip = FindMatchingTrip(trips, vehicle);
                var matchedAsset = matchedTrip?.Asset ?? FindMatchingVehicleAsset(vehicleAssets, vehicle);

                if (vehicle.Latitude.HasValue && vehicle.Longitude.HasValue)
                {
                    var observedAt = (vehicle.GpsActualTimeUtc ?? vehicle.DeviceDatetimeUtc)?.ToUniversalTime();
                    if (observedAt.HasValue)
                    {
                        if (matchedTrip is not null &&
                            (!matchedTrip.LastGpsAt.HasValue || observedAt.Value > matchedTrip.LastGpsAt.Value))
                        {
                            matchedTrip.LastLat = vehicle.Latitude.Value;
                            matchedTrip.LastLng = vehicle.Longitude.Value;
                            matchedTrip.LastGpsAt = observedAt.Value;
                            hasDbChanges = true;
                        }

                        if (matchedAsset is not null)
                        {
                            if (!matchedAsset.LastValidDataAt.HasValue || observedAt.Value > matchedAsset.LastValidDataAt.Value)
                            {
                                matchedAsset.LastValidDataAt = observedAt.Value;
                                hasDbChanges = true;
                            }

                            if (!matchedAsset.LastHeartbeat.HasValue || observedAt.Value > matchedAsset.LastHeartbeat.Value)
                            {
                                matchedAsset.LastHeartbeat = observedAt.Value;
                                hasDbChanges = true;
                            }
                        }
                    }
                }

                enriched.Add(vehicle with
                {
                    MatchedTripId = matchedTrip?.Id,
                    MatchedAssetId = matchedAsset?.Id,
                    MatchedSiteId = matchedTrip?.SiteId ?? matchedAsset?.SiteId,
                    MatchedSiteName = matchedTrip?.Site.Name ?? matchedAsset?.Site.Name,
                    TripReference = matchedTrip?.TripReference,
                    LoadStatus = matchedTrip?.LoadStatus
                });
            }

            if (hasDbChanges)
            {
                await dbContext.SaveChangesAsync(cancellationToken);
            }

            return enriched;
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to synchronize Way4Track live GPS fixes with PostgreSQL fleet records; retaining live feed snapshot.");
            return incomingVehicles;
        }
    }

    private static VehicleTrip? FindMatchingTrip(List<VehicleTrip> trips, Way4TrackVehicleDto vehicle)
    {
        return trips.FirstOrDefault(t =>
            (!string.IsNullOrWhiteSpace(vehicle.VehicleNo) &&
             string.Equals(t.VehicleNumber, vehicle.VehicleNo, StringComparison.OrdinalIgnoreCase)) ||
            (!string.IsNullOrWhiteSpace(vehicle.Imei) &&
             string.Equals(t.TrackerId, vehicle.Imei, StringComparison.OrdinalIgnoreCase)));
    }

    private static Asset? FindMatchingVehicleAsset(List<Asset> assets, Way4TrackVehicleDto vehicle)
    {
        return assets.FirstOrDefault(a =>
            (!string.IsNullOrWhiteSpace(vehicle.Imei) &&
             string.Equals(a.SourceIdentifier, vehicle.Imei, StringComparison.OrdinalIgnoreCase)) ||
            (!string.IsNullOrWhiteSpace(vehicle.VehicleNo) &&
             (string.Equals(a.SourceIdentifier, vehicle.VehicleNo, StringComparison.OrdinalIgnoreCase) ||
              a.Name.Contains(vehicle.VehicleNo, StringComparison.OrdinalIgnoreCase))));
    }

    public void Dispose()
    {
        _syncLock.Dispose();
    }
}

public class Way4TrackPollingService(
    IWay4TrackSyncService syncService,
    IWay4TrackLiveStore liveStore,
    IOptions<Way4TrackOptions> way4TrackOptionsAccessor,
    ILogger<Way4TrackPollingService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var options = way4TrackOptionsAccessor.Value;
        if (!options.IsConfigured)
        {
            liveStore.MarkUnconfigured();
            logger.LogWarning(
                "Way4Track GPS polling disabled: Way4Track:Username or Way4Track:Password is not configured.");
            return;
        }

        var intervalSeconds = options.GetEffectivePollIntervalSeconds();
        logger.LogInformation(
            "Starting Way4Track GPS background polling (ProjectId={ProjectId}, Interval={IntervalSeconds}s).",
            options.ProjectId,
            intervalSeconds);

        await RunPollIterationSafelyAsync(stoppingToken);

        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(intervalSeconds));
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                if (!await timer.WaitForNextTickAsync(stoppingToken))
                {
                    break;
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }

            await RunPollIterationSafelyAsync(stoppingToken);
        }
    }

    private async Task RunPollIterationSafelyAsync(CancellationToken stoppingToken)
    {
        try
        {
            await syncService.SyncOnceAsync(stoppingToken);
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            // Normal shutdown
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Unhandled exception during Way4Track GPS polling iteration; will retry on next tick.");
            liveStore.RecordFailure("Way4Track GPS polling failed unexpectedly.", DateTimeOffset.UtcNow);
        }
    }
}
