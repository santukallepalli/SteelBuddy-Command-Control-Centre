using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BuddyCommand.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddAssetRtspUrl : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "rtsp_url",
                table: "assets",
                type: "character varying(1000)",
                maxLength: 1000,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "rtsp_url",
                table: "assets");
        }
    }
}
