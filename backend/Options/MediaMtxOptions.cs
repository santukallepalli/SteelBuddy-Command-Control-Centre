using System.Text.RegularExpressions;

namespace BuddyCommand.Api.Options;

public partial class MediaMtxOptions
{
    public const string SectionName = "MediaMtx";

    public string ApiBaseUrl { get; set; } = "http://127.0.0.1:9997";
    public int TimeoutSeconds { get; set; } = 5;
    public bool Enabled { get; set; } = true;
    public bool SourceOnDemand { get; set; } = true;
    public string RtspTransport { get; set; } = "tcp";
    public string? FallbackRtspTemplate { get; set; }
    public Dictionary<string, string> ChannelRtspOverrides { get; set; } = new(StringComparer.OrdinalIgnoreCase);

    public string? ResolveRtspSource(string? sourceIdentifier, string? explicitRtspUrl)
    {
        if (!string.IsNullOrWhiteSpace(explicitRtspUrl))
        {
            return explicitRtspUrl.Trim();
        }

        if (string.IsNullOrWhiteSpace(sourceIdentifier))
        {
            return null;
        }

        var trimmedId = sourceIdentifier.Trim();
        if (ChannelRtspOverrides.TryGetValue(trimmedId, out var overrideUrl) &&
            !string.IsNullOrWhiteSpace(overrideUrl))
        {
            return overrideUrl.Trim();
        }

        if (string.IsNullOrWhiteSpace(FallbackRtspTemplate))
        {
            return null;
        }

        var template = FallbackRtspTemplate.Trim();
        var trailingDigitsMatch = TrailingDigitsRegex().Match(trimmedId);
        var paddedChannel = trailingDigitsMatch.Success ? trailingDigitsMatch.Groups[1].Value : string.Empty;
        var channelNumber = trailingDigitsMatch.Success && int.TryParse(paddedChannel, out var parsed)
            ? parsed.ToString()
            : string.Empty;

        if ((template.Contains("{channelNumber}", StringComparison.Ordinal) ||
             template.Contains("{channelNumberPadded}", StringComparison.Ordinal)) &&
            string.IsNullOrEmpty(channelNumber))
        {
            return null;
        }

        return template
            .Replace("{sourceIdentifier}", trimmedId, StringComparison.Ordinal)
            .Replace("{channelNumber}", channelNumber, StringComparison.Ordinal)
            .Replace("{channelNumberPadded}", paddedChannel, StringComparison.Ordinal);
    }

    public static bool IsValidRtspUrl(string? url)
    {
        if (string.IsNullOrWhiteSpace(url))
        {
            return false;
        }

        if (!Uri.TryCreate(url.Trim(), UriKind.Absolute, out var uri))
        {
            return false;
        }

        return string.Equals(uri.Scheme, "rtsp", StringComparison.OrdinalIgnoreCase) ||
               string.Equals(uri.Scheme, "rtsps", StringComparison.OrdinalIgnoreCase);
    }

    public static string MaskRtspCredentials(string url)
    {
        if (Uri.TryCreate(url, UriKind.Absolute, out var uri) && !string.IsNullOrEmpty(uri.UserInfo))
        {
            var builder = new UriBuilder(uri)
            {
                UserName = "***",
                Password = string.Empty
            };
            return builder.Uri.ToString();
        }

        return url;
    }

    [GeneratedRegex(@"(\d+)$")]
    private static partial Regex TrailingDigitsRegex();
}
