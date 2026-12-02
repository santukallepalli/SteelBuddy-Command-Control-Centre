namespace BuddyCommand.Api.Options;

public class MediaGatewayOptions
{
    public const string SectionName = "MediaGateway";

    public string? BaseUrl { get; set; }

    public string? BuildWhepUrl(string? sourceIdentifier)
    {
        if (string.IsNullOrWhiteSpace(BaseUrl) || string.IsNullOrWhiteSpace(sourceIdentifier))
        {
            return null;
        }

        var normalizedBase = BaseUrl.Trim().TrimEnd('/');
        var normalizedSource = Uri.EscapeDataString(sourceIdentifier.Trim());
        return $"{normalizedBase}/{normalizedSource}/whep";
    }

    public (string GatewayStatus, string? WhepUrl) ResolveEndpoint(string? sourceIdentifier)
    {
        var whepUrl = BuildWhepUrl(sourceIdentifier);
        return (whepUrl is not null ? "Ready" : "AwaitingMediaGateway", whepUrl);
    }
}
