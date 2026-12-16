/**
 * Fetches the public YouTube channel Atom feed and returns recent uploads.
 * No YouTube API key is required. The channel ID is public, not a secret.
 */
exports.handler = async function (event) {
  const channelId = String(event.queryStringParameters?.channelId || "").trim();
  if (!/^UC[A-Za-z0-9_-]{10,}$/.test(channelId)) {
    return json(400, { error: "Укажи корректный YouTube Channel ID (формат UC...).", videos: [] });
  }

  try {
    const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
    const response = await fetch(feedUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; GRastSite/1.0)" }
    });
    if (!response.ok) throw new Error(`YouTube вернул ${response.status}`);
    const xml = await response.text();
    const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(match => match[1]);
    const videos = entries.map(entry => {
      const videoId = readTag(entry, "yt:videoId");
      if (!videoId) return null;
      return {
        videoId,
        title: readTag(entry, "title") || "Новый ролик",
        published: readTag(entry, "published") || "",
        url: `https://www.youtube.com/watch?v=${videoId}`,
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
      };
    }).filter(Boolean).slice(0, 15);

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=1800"
      },
      body: JSON.stringify({ videos, fetchedAt: new Date().toISOString() })
    };
  } catch (error) {
    return json(502, { error: "Не получилось получить список видео YouTube.", detail: String(error.message || error), videos: [] });
  }
};

function readTag(xml, tag) {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = xml.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, "i"));
  return match ? decodeXml(match[1].trim()) : "";
}

function decodeXml(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)));
}

function json(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    body: JSON.stringify(body)
  };
}
