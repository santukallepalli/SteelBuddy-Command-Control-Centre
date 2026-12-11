namespace BuddyCommand.Api.Options;

public class Way4TrackOptions
{
    public const string SectionName = "Way4Track";

    public bool Enabled { get; set; } = true;
    public string BaseUrl { get; set; } = "http://15.207.135.30";
    public string Username { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public int ProjectId { get; set; } = 37;
    public int PollIntervalSeconds { get; set; } = 65;
    public int MinFetchCooldownSeconds { get; set; } = 55;
    public int RequestTimeoutSeconds { get; set; } = 15;
    public int TokenRefreshMinutes { get; set; } = 50;

    public int GetEffectivePollIntervalSeconds() => Math.Max(60, PollIntervalSeconds);

    public bool IsConfigured =>
        Enabled &&
        !string.IsNullOrWhiteSpace(BaseUrl) &&
        !string.IsNullOrWhiteSpace(Username) &&
        !string.IsNullOrWhiteSpace(Password);

    public string BuildEndpointUrl(string relativePathAndQuery)
    {
        var normalizedBase = BaseUrl.Trim().TrimEnd('/');
        var normalizedPath = relativePathAndQuery.TrimStart('/');
        return $"{normalizedBase}/{normalizedPath}";
    }
}
