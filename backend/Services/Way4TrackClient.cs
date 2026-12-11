using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using BuddyCommand.Api.DTOs.Operations;
using BuddyCommand.Api.Options;
using Microsoft.Extensions.Options;

namespace BuddyCommand.Api.Services;

public record Way4TrackFetchResult(
    bool Success,
    bool IsConfigured,
    string? ErrorMessage,
    IReadOnlyList<Way4TrackVehicleDto> Vehicles);

public interface IWay4TrackTokenProvider
{
    Task<string> GetTokenAsync(
        Func<CancellationToken, Task<string>> generateTokenAsync,
        CancellationToken cancellationToken = default);

    void InvalidateToken(string? failedToken);
}

/// <summary>
/// Singleton token cache protecting against concurrent Way4Track auth stampedes.
/// </summary>
public class Way4TrackTokenProvider(
    IOptions<Way4TrackOptions> way4TrackOptionsAccessor,
    TimeProvider? timeProvider = null) : IWay4TrackTokenProvider, IDisposable
{
    private readonly SemaphoreSlim _tokenLock = new(1, 1);
    private readonly TimeProvider _timeProvider = timeProvider ?? TimeProvider.System;
    private string? _cachedToken;
    private DateTimeOffset _expiresAtUtc = DateTimeOffset.MinValue;

    public async Task<string> GetTokenAsync(
        Func<CancellationToken, Task<string>> generateTokenAsync,
        CancellationToken cancellationToken = default)
    {
        var now = _timeProvider.GetUtcNow();
        if (!string.IsNullOrWhiteSpace(_cachedToken) && now < _expiresAtUtc)
        {
            return _cachedToken;
        }

        await _tokenLock.WaitAsync(cancellationToken);
        try
        {
            now = _timeProvider.GetUtcNow();
            if (!string.IsNullOrWhiteSpace(_cachedToken) && now < _expiresAtUtc)
            {
                return _cachedToken;
            }

            var freshToken = await generateTokenAsync(cancellationToken);
            var ttlMinutes = Math.Max(1, way4TrackOptionsAccessor.Value.TokenRefreshMinutes);
            _cachedToken = freshToken;
            _expiresAtUtc = _timeProvider.GetUtcNow().AddMinutes(ttlMinutes);
            return freshToken;
        }
        finally
        {
            _tokenLock.Release();
        }
    }

    public void InvalidateToken(string? failedToken)
    {
        if (string.IsNullOrWhiteSpace(failedToken))
        {
            return;
        }

        _tokenLock.Wait();
        try
        {
            if (string.Equals(_cachedToken, failedToken, StringComparison.Ordinal))
            {
                _cachedToken = null;
                _expiresAtUtc = DateTimeOffset.MinValue;
            }
        }
        finally
        {
            _tokenLock.Release();
        }
    }

    public void Dispose()
    {
        _tokenLock.Dispose();
    }
}

public interface IWay4TrackClient
{
    Task<Way4TrackFetchResult> FetchLiveVehiclesAsync(CancellationToken cancellationToken = default);
}

public partial class Way4TrackClient(
    HttpClient httpClient,
    IWay4TrackTokenProvider tokenProvider,
    IOptions<Way4TrackOptions> way4TrackOptionsAccessor,
    IOptions<OperationsOptions> operationsOptionsAccessor,
    ILogger<Way4TrackClient> logger) : IWay4TrackClient
{
    private static readonly Dictionary<string, string> LiveDataRequestBody = new()
    {
        ["Company_names"] = string.Empty,
        ["vehicle nos"] = string.Empty,
        ["imei nos"] = string.Empty,
        ["format"] = "json"
    };

    public async Task<Way4TrackFetchResult> FetchLiveVehiclesAsync(CancellationToken cancellationToken = default)
    {
        var options = way4TrackOptionsAccessor.Value;
        if (!options.IsConfigured)
        {
            return new Way4TrackFetchResult(
                Success: false,
                IsConfigured: false,
                ErrorMessage: "Way4Track GPS credentials are not configured.",
                Vehicles: []);
        }

        var staleThreshold = Math.Max(1, operationsOptionsAccessor.Value.StaleSourceThresholdMinutes);
        var attempt = 0;

        while (attempt < 2)
        {
            attempt++;
            string token;
            try
            {
                token = await tokenProvider.GetTokenAsync(
                    ct => GenerateAccessTokenAsync(options, ct),
                    cancellationToken);
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "Way4Track access token request failed.");
                return new Way4TrackFetchResult(
                    Success: false,
                    IsConfigured: true,
                    ErrorMessage: ex.Message,
                    Vehicles: []);
            }

            try
            {
                var liveUrl = options.BuildEndpointUrl($"webservice?token=getTokenBaseLiveData&ProjectId={options.ProjectId}");
                using var jsonContent = CreateJsonContent(LiveDataRequestBody);
                using var request = new HttpRequestMessage(HttpMethod.Post, liveUrl)
                {
                    Content = jsonContent
                };
                request.Headers.TryAddWithoutValidation("auth-code", token);

                using var response = await httpClient.SendAsync(request, cancellationToken);
                if (response.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
                {
                    tokenProvider.InvalidateToken(token);
                    if (attempt == 1)
                    {
                        logger.LogInformation("Way4Track returned HTTP {StatusCode}; refreshing auth-code token and retrying.", (int)response.StatusCode);
                        continue;
                    }

                    return new Way4TrackFetchResult(
                        Success: false,
                        IsConfigured: true,
                        ErrorMessage: $"Way4Track rejected auth-code token (HTTP {(int)response.StatusCode}).",
                        Vehicles: []);
                }

                var rawBody = await response.Content.ReadAsStringAsync(cancellationToken);
                if (!response.IsSuccessStatusCode)
                {
                    logger.LogWarning(
                        "Way4Track live telemetry endpoint returned HTTP {StatusCode}: {BodySnippet}",
                        (int)response.StatusCode,
                        SanitizeBodySnippet(rawBody));
                    return new Way4TrackFetchResult(
                        Success: false,
                        IsConfigured: true,
                        ErrorMessage: $"Way4Track returned HTTP {(int)response.StatusCode}.",
                        Vehicles: []);
                }

                var evaluatedAtUtc = DateTimeOffset.UtcNow;
                var parsed = Way4TrackJsonParser.ParseLiveDataResponse(rawBody, evaluatedAtUtc, staleThreshold);
                if (!parsed.Success && parsed.IsAuthError)
                {
                    tokenProvider.InvalidateToken(token);
                    if (attempt == 1)
                    {
                        logger.LogInformation("Way4Track returned an invalid/expired token response; regenerating auth-code token and retrying.");
                        continue;
                    }
                }

                if (!parsed.Success)
                {
                    logger.LogWarning(
                        "Way4Track live telemetry parse failed ({Error}). Response snippet: {BodySnippet}",
                        parsed.ErrorMessage,
                        SanitizeBodySnippet(rawBody));
                    return new Way4TrackFetchResult(
                        Success: false,
                        IsConfigured: true,
                        ErrorMessage: parsed.ErrorMessage ?? "Failed to parse Way4Track live response.",
                        Vehicles: []);
                }

                if (parsed.Vehicles.Count == 0)
                {
                    logger.LogWarning(
                        "Way4Track live telemetry returned HTTP {StatusCode} with 0 vehicles. Response snippet: {BodySnippet}",
                        (int)response.StatusCode,
                        SanitizeBodySnippet(rawBody));
                }

                return new Way4TrackFetchResult(
                    Success: true,
                    IsConfigured: true,
                    ErrorMessage: null,
                    Vehicles: parsed.Vehicles);
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or InvalidOperationException or JsonException)
            {
                logger.LogWarning(ex, "Way4Track live telemetry request failed.");
                return new Way4TrackFetchResult(
                    Success: false,
                    IsConfigured: true,
                    ErrorMessage: "Way4Track GPS API is temporarily unreachable or timed out.",
                    Vehicles: []);
            }
        }

        return new Way4TrackFetchResult(
            Success: false,
            IsConfigured: true,
            ErrorMessage: "Way4Track authentication retry exhausted.",
            Vehicles: []);
    }

    private async Task<string> GenerateAccessTokenAsync(Way4TrackOptions options, CancellationToken cancellationToken)
    {
        var tokenUrl = options.BuildEndpointUrl("webservice?token=generateAccessToken");
        var authPayload = new
        {
            username = options.Username,
            password = options.Password
        };

        using var authContent = CreateJsonContent(authPayload);
        using var response = await httpClient.PostAsync(tokenUrl, authContent, cancellationToken);
        var rawBody = await response.Content.ReadAsStringAsync(cancellationToken);

        if (!response.IsSuccessStatusCode)
        {
            logger.LogWarning(
                "Way4Track token request failed with HTTP {StatusCode}: {BodySnippet}",
                (int)response.StatusCode,
                SanitizeBodySnippet(rawBody));
            throw new InvalidOperationException($"Way4Track token request failed with HTTP {(int)response.StatusCode}.");
        }

        var parsed = Way4TrackJsonParser.ParseTokenResponse(rawBody);
        if (!parsed.Success || string.IsNullOrWhiteSpace(parsed.Token))
        {
            logger.LogWarning(
                "Way4Track token response rejected ({Message}). Response snippet: {BodySnippet}",
                parsed.Message ?? "No token returned",
                SanitizeBodySnippet(rawBody));
            throw new InvalidOperationException(parsed.Message ?? "Way4Track did not return a valid access token.");
        }

        return parsed.Token;
    }

    private static StringContent CreateJsonContent(object payload) =>
        new(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");

    private static string SanitizeBodySnippet(string? rawBody)
    {
        if (string.IsNullOrWhiteSpace(rawBody))
        {
            return "<empty>";
        }

        var flattened = rawBody
            .Replace("\r", " ", StringComparison.Ordinal)
            .Replace("\n", " ", StringComparison.Ordinal)
            .Trim();

        flattened = RedactTokenRegex().Replace(flattened, "$1\"***\"");
        return flattened.Length <= 240 ? flattened : $"{flattened[..240]}...";
    }

    [GeneratedRegex("(\"(?:token|password|auth-code)\"\\s*:\\s*)\"[^\"]*\"", RegexOptions.IgnoreCase)]
    private static partial Regex RedactTokenRegex();
}
