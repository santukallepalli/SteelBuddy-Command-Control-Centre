using BuddyCommand.Api.Data;
using BuddyCommand.Api.Models;
using BuddyCommand.Api.Options;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace BuddyCommand.Api.Services;

public class MediaMtxStartupSyncService(
    IServiceScopeFactory scopeFactory,
    IMediaMtxControlClient mediaMtxControlClient,
    IOptions<MediaMtxOptions> mediaMtxOptions,
    ILogger<MediaMtxStartupSyncService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var options = mediaMtxOptions.Value;
        if (!options.Enabled)
        {
            logger.LogInformation("MediaMTX startup sync skipped because MediaMtx:Enabled is false.");
            return;
        }

        if (string.IsNullOrWhiteSpace(options.ApiBaseUrl))
        {
            logger.LogWarning("MediaMTX startup sync skipped because MediaMtx:ApiBaseUrl is not configured.");
            return;
        }

        List<(string SourceIdentifier, string? RtspUrl, AssetStatus Status)> cameras;
        try
        {
            await using var scope = scopeFactory.CreateAsyncScope();
            var dbContext = scope.ServiceProvider.GetRequiredService<AppDbContext>();

            cameras = await dbContext.Assets
                .AsNoTracking()
                .Where(a => a.AssetType == AssetType.CCTV_Channel)
                .OrderBy(a => a.SourceIdentifier)
                .Select(a => new ValueTuple<string, string?, AssetStatus>(a.SourceIdentifier, a.RtspUrl, a.Status))
                .ToListAsync(stoppingToken);
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            return;
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "MediaMTX startup sync failed while querying PostgreSQL camera assets.");
            return;
        }

        var synced = 0;
        var removed = 0;
        var skippedNoRtsp = 0;
        var failed = 0;

        foreach (var (sourceIdentifier, rtspUrl, status) in cameras)
        {
            if (stoppingToken.IsCancellationRequested)
            {
                break;
            }

            if (string.IsNullOrWhiteSpace(sourceIdentifier))
            {
                continue;
            }

            var isActive = status == AssetStatus.Online || status == AssetStatus.Degraded;
            if (!isActive)
            {
                var deleted = await mediaMtxControlClient.DeletePathAsync(sourceIdentifier, stoppingToken);
                if (deleted)
                {
                    removed++;
                }
                else
                {
                    failed++;
                }
                continue;
            }

            var resolvedSource = options.ResolveRtspSource(sourceIdentifier, rtspUrl);
            if (string.IsNullOrWhiteSpace(resolvedSource))
            {
                skippedNoRtsp++;
                continue;
            }

            var ok = await mediaMtxControlClient.UpsertPathAsync(sourceIdentifier, resolvedSource, stoppingToken);
            if (ok)
            {
                synced++;
            }
            else
            {
                failed++;
            }
        }

        logger.LogInformation(
            "MediaMTX startup sync complete: {Total} camera(s) checked, {Synced} active path(s) synced, {Removed} inactive path(s) ensured removed, {Skipped} skipped (no RTSP URL), {Failed} failed.",
            cameras.Count,
            synced,
            removed,
            skippedNoRtsp,
            failed);
    }
}
