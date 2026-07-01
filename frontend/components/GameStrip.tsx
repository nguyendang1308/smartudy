import { Icon } from "@/lib/icons";
import { getTranslations } from "next-intl/server";

export async function GameStrip() {
  const t = await getTranslations("landing");
  return (
    <section>
      <div className="wrap">
        <div className="game reveal">
          <div>
            <h2>{t("game.title")}</h2>
            <p>{t("game.subtitle")}</p>
          </div>
          <div>
            <div className="gstat">
              <span className="em">
                <Icon.Streak size={24} aria-hidden />
              </span>
              <div>
                <div className="big">{t("game.stat1Value", { n: 5 })}</div>
                <div className="lab">{t("game.stat1Label")}</div>
              </div>
            </div>
            <div className="gstat">
              <span className="em">
                <Icon.Xp size={24} aria-hidden />
              </span>
              <div>
                <div className="big">1.240</div>
                <div className="lab">{t("game.stat2Label")}</div>
              </div>
            </div>
            <div className="gstat">
              <span className="em">
                <Icon.Badge size={24} aria-hidden />
              </span>
              <div>
                <div className="big">8 / 24</div>
                <div className="lab">{t("game.stat3Label")}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
