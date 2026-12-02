using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Serialization;
using BuddyCommand.Api.Options;
using Microsoft.Extensions.Options;

namespace BuddyCommand.Api.Services;

public interface IMediaMtxControlClient
{
    Task<bool> UpsertPathAsync(string pathName, string rtspSource, CancellationToken cancellationToken = default);
    Task<bool> DeletePathAsync(string pathName, CancellationToken cancellationToken = default);
}

public class MediaMtxControlClient(
    HttpClient httpClient,
    IOptions<MediaMtxOptions> mediaMtxOptions,
    ILogger<MediaMtxControlClient> logger) : IMediaMtxControlClient
{
    public async Task<bool> UpsertPathAsync(
        string pathName,
        string rtspSource,
        CancellationToken cancellationToken = default)
    {
        var options = mediaMtxOptions.Value;
        if (!IsConfigured(options, pathName) || string.IsNullOrWhiteSpace(rtspSource))
        {
            return false;
        }

        var normalizedPath = pathName.Trim();
        var normalizedSource = rtspSource.Trim();
        var maskedSource = MediaMtxOptions.MaskRtspCredentials(normalizedSource);
        var encodedPath = Uri.EscapeDataString(normalizedPath);

        var payload = new MediaMtxPathConfigRequest(
            Source: normalizedSource,
            SourceOnDemand: options.SourceOnDemand,
            RtspTransport: string.IsNullOrWhiteSpace(options.RtspTransport) ? "tcp" : options.RtspTransport.Trim());

        try
        {
            using var patchResponse = await httpClient.PatchAsJsonAsync(
                $"v3/config/paths/patch/{encodedPath}",
                payload,
                cancellationToken);

            if (patchResponse.IsSuccessStatusCode)
            {
                logger.LogInformation(
                    "Updated MediaMTX path '{PathName}' -> '{RtspSource}'.",
                    normalizedPath,
                    maskedSource);
                return true;
            }

            if (patchResponse.StatusCode == HttpStatusCode.NotFound)
            {
                using var addResponse = await httpClient.PostAsJsonAsync(
                    $"v3/config/paths/add/{encodedPath}",
                    payload,
                    cancellationToken);

                if (addResponse.IsSuccessStatusCode)
                {
                    logger.LogInformation(
                        "Added MediaMTX path '{PathName}' -> '{RtspSource}'.",
                        normalizedPath,
                        maskedSource);
                    return true;
                }

                var addBody = await SafeReadBodyAsync(addResponse, cancellationToken);
                logger.LogWarning(
                    "MediaMTX failed to add path '{PathName}' (HTTP {StatusCode}): {Body}",
                    normalizedPath,
                    (int)addResponse.StatusCode,
                    addBody);
                return false;
            }

            var patchBody = await SafeReadBodyAsync(patchResponse, cancellationToken);
            logger.LogWarning(
                "MediaMTX failed to patch path '{PathName}' (HTTP {StatusCode}): {Body}",
                normalizedPath,
                (int)patchResponse.StatusCode,
                patchBody);
            return false;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or InvalidOperationException)
        {
            logger.LogWarning(
                ex,
                "MediaMTX Control API unreachable while upserting path '{PathName}' ({RtspSource}).",
                normalizedPath,
                maskedSource);
            return false;
        }
    }

    public async Task<bool> DeletePathAsync(
        string pathName,
        CancellationToken cancellationToken = default)
    {
        var options = mediaMtxOptions.Value;
        if (!IsConfigured(options, pathName))
        {
            return false;
        }

        var normalizedPath = pathName.Trim();
        var encodedPath = Uri.EscapeDataString(normalizedPath);

        try
        {
            using var response = await httpClient.DeleteAsync(
                $"v3/config/paths/delete/{encodedPath}",
                cancellationToken);

            if (response.IsSuccessStatusCode)
            {
                logger.LogInformation("Deleted MediaMTX path '{PathName}'.", normalizedPath);
                return true;
            }

            if (response.StatusCode == HttpStatusCode.NotFound)
            {
                logger.LogDebug(
                    "MediaMTX path '{PathName}' was already absent during delete.",
                    normalizedPath);
                return true;
            }

            var body = await SafeReadBodyAsync(response, cancellationToken);
            logger.LogWarning(
                "MediaMTX failed to delete path '{PathName}' (HTTP {StatusCode}): {Body}",
                normalizedPath,
                (int)response.StatusCode,
                body);
            return false;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or InvalidOperationException)
        {
            logger.LogWarning(
                ex,
                "MediaMTX Control API unreachable while deleting path '{PathName}'.",
                normalizedPath);
            return false;
        }
    }

    private bool IsConfigured(MediaMtxOptions options, string pathName)
    {
        if (!options.Enabled)
        {
            logger.LogDebug("MediaMTX sync skipped for '{PathName}' because MediaMtx:Enabled is false.", pathName);
            return false;
        }

        if (httpClient.BaseAddress is null || string.IsNullOrWhiteSpace(pathName))
        {
            logger.LogDebug("MediaMTX sync skipped because ApiBaseUrl or pathName is missing.");
            return false;
        }

        return true;
    }

    private static async Task<string> SafeReadBodyAsync(HttpResponseMessage response, CancellationToken cancellationToken)
    {
        try
        {
            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            return string.IsNullOrWhiteSpace(body) ? "<empty>" : body.Trim();
        }
        catch
        {
            return "<unreadable>";
        }
    }

    private sealed record MediaMtxPathConfigRequest(
        [property: JsonPropertyName("source")] string Source,
        [property: JsonPropertyName("sourceOnDemand")] bool SourceOnDemand,
        [property: JsonPropertyName("rtspTransport")] string RtspTransport);
}
