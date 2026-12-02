namespace BuddyCommand.Api.Options;

public class OperationsOptions
{
    public const string SectionName = "Operations";

    public int StaleSourceThresholdMinutes { get; set; } = 15;
}
