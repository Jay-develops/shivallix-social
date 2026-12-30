// Jay's yes, tied to the exact post. The stamp covers the accounts, caption and every media file, so any change after
// his yes makes it invalid and the post stays unposted. Written by D:/shivallix/studio (approve), checked by autopost.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export function stamp(p, root) {
  const h = createHash('sha256').update(JSON.stringify([p.id, p.brand || 'shivallix', p.format, p.caption || '']));
  if (p.song) h.update(JSON.stringify([p.song.id, p.song.title]));      // the song is part of what Jay said yes to
  if (p.fb === false) h.update('Instagram only');
  if (p.trial) h.update('trial reel');                                    // a yes to a trial is not a yes to a normal post (30 Dec 2026)
  if (p.fb) h.update(JSON.stringify(['fb', p.fb.caption || '']));        // Facebook's own text and film, where a post has them (24 Dec 2026)
  for (const f of [p.video, p.cover, ...(p.slides || []), p.fb?.video].filter(Boolean)) h.update(fs.readFileSync(path.join(root, f)));
  return h.digest('hex').slice(0, 24);
}
export const approved = (p, root) => { try { return !!p.ok && p.ok === stamp(p, root); } catch { return false; } };
