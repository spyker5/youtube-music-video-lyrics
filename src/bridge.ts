// The main world can read the player's public metadata. Extension privileges
// and network access stay in the isolated content script / service worker.
type YouTubePlayer = HTMLElement & {
    getVideoData?: () => { video_id?: string; title?: string; author?: string; isLive?: boolean };
};

function emit(): void {
    const player = document.querySelector<YouTubePlayer>("#movie_player");
    const video = document.querySelector<HTMLVideoElement>("ytmusic-player video, #movie_player video");
    const bar = document.querySelector("ytmusic-player-bar");
    let data: ReturnType<NonNullable<YouTubePlayer["getVideoData"]>> | undefined;
    try { data = player?.getVideoData?.(); } catch { /* Player is being replaced. */ }

    const ad = Boolean(document.querySelector(
        "#movie_player.ad-showing, #movie_player.ad-interrupting, ytmusic-player-bar.advertisement, ytmusic-miniplayer.advertisement"
    ));
    const metadata = navigator.mediaSession?.metadata;
    const title = bar?.querySelector(".title")?.textContent?.trim()
        || metadata?.title || data?.title || "";
    const artistLinks = Array.from(bar?.querySelectorAll<HTMLAnchorElement>(
        '.byline a[href*="/channel/"], .byline a[href*="/browse/UC"]'
    ) ?? []).map(link => link.textContent?.trim()).filter(Boolean);
    const byline = bar?.querySelector(".byline")?.textContent?.trim() ?? "";
    let artist = artistLinks.length ? artistLinks.join(", ")
        : metadata?.artist || byline.split(/\s*[•·]\s*/)[0] || data?.author || "";
    let songTitle = title;
    // Non-catalog videos commonly put the artist in the title and the channel
    // in the byline. Do not split catalog track names that contain a hyphen.
    if (!metadata?.album) {
        const parts = title.match(/^(.+?)\s+[-–—]\s+(.+)$/);
        if (parts && (!metadata?.artist || artist === data?.author ||
            parts[1].toLowerCase() === artist.toLowerCase())) {
            artist = parts[1].trim();
            songTitle = parts[2].trim();
        }
    }
    artist = artist.replace(/\s+-\s+Topic$/i, "");
    const artwork = metadata?.artwork?.[0]?.src ?? "";
    const artworkId = artwork.match(/\/(?:vi|vi_webp)\/([\w-]{11})\//)?.[1];
    // Playback metadata takes precedence over the browsed URL (SPA navigation).
    const id = data?.video_id || artworkId || new URL(location.href).searchParams.get("v");
    const duration = video?.duration;
    const track = !ad && !data?.isLive && id && /^[\w-]{11}$/.test(id)
        && songTitle && artist && duration && Number.isFinite(duration)
        ? { id, title: songTitle, artist, album: metadata?.album ?? "", duration }
        : null;

    window.postMessage({ source: "ytmv-player-v1", track }, location.origin);
}

window.setInterval(emit, 500);
document.addEventListener("yt-navigate-finish", emit);
document.addEventListener("loadedmetadata", emit, true);
emit();
