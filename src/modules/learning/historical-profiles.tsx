import Image from "next/image";
import styles from "./reader.module.css";
import { safeMedia } from "./catalog";
import { safeSource } from "@/modules/sites/article";
import type { HistoricalProfile, HistoricalProfileRole } from "@/modules/traditions/profiles";

type MediaItem = { id: string; type: string; url: string; altText?: string | null };

const groups: { role: HistoricalProfileRole; label: string }[] = [
  { role: "COMMAND", label: "Chỉ huy" },
  { role: "POLITICAL", label: "Công tác chính trị" },
];

export function HistoricalProfilesSection({
  slug,
  profiles,
  media,
}: {
  slug: string;
  profiles?: HistoricalProfile[] | null;
  media: MediaItem[];
}) {
  const list = Array.isArray(profiles) ? profiles : [];
  const imageById = new Map(
    media
      .filter(m => m.type === "IMAGE" && safeMedia(m.url))
      .map(m => [m.id, m]),
  );

  return (
    <section className={styles.profiles} id={slug + "-leaders"} aria-labelledby={slug + "-leaders-title"}>
      <h2 id={slug + "-leaders-title"}>Lãnh đạo qua các thời kỳ</h2>
      {list.length === 0 ? (
        <p className="profilesEmpty">Chưa có hồ sơ lịch sử được cập nhật cho chuyên đề này.</p>
      ) : (
        <div className={styles.groups}>
          {groups.map(({ role, label }) => {
            const items = list.filter(p => p.role === role).sort((a, b) => a.sortOrder - b.sortOrder);
            return (
              <div className="profileGroup" key={role}>
                <h3>{label}</h3>
                {items.length === 0 ? (
                  <p className="profilesEmpty">Chưa có hồ sơ trong nhóm này.</p>
                ) : (
                  <ul className="profileList">
                    {items.map(profile => {
                      const portrait = profile.mediaId ? imageById.get(profile.mediaId) : undefined;
                      const safeHref = safeSource(profile.source) ? profile.source : null;
                      return (
                        <li className="profileCard" key={profile.id}>
                          {portrait && (
                            <Image
                              unoptimized
                              src={portrait.url}
                              width={76}
                              height={96}
                              alt={portrait.altText || profile.name}
                              loading="lazy"
                            />
                          )}
                          <div className="profileBody">
                            <p className="profileRole">{profile.title}</p>
                            <h4>{profile.name}</h4>
                            <p className="profilePeriod">{profile.period}</p>
                            {profile.verification === "provisional" && (
                              <p className="profileWarning">Tư liệu tạm · cần đối chiếu thêm</p>
                            )}
                            {profile.note && <p className="profileNote">{profile.note}</p>}
                            {safeHref && (
                              <a className="profileSource" href={safeHref} target="_blank" rel="noopener noreferrer">
                                Nguồn tham khảo ↗
                              </a>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
