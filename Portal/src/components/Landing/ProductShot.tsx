import Image from "next/image";
import { useTranslations } from "next-intl";
import { SCREENSHOTS, type ScreenshotName } from "./screenshots";

export function ProductShot({ name }: { name: ScreenshotName }) {
    const t = useTranslations("Marketing.shots");
    const shot: (typeof SCREENSHOTS)[ ScreenshotName ] & { bare?: boolean } = SCREENSHOTS[ name ];
    return (
        <figure className={shot.bare ? "product-shot product-shot--bare" : "product-shot"}>
            <div className="product-shot__frame">
                {!shot.bare && (
                    <div className="product-shot__bar" aria-hidden="true">
                        <span /><span /><span />
                    </div>
                )}
                <Image
                    src={shot.src}
                    alt={t(`${name}.alt`)}
                    width={shot.width}
                    height={shot.height}
                    sizes={shot.bare ? "(min-width: 800px) 720px, 100vw" : "(min-width: 1120px) 1056px, 100vw"}
                    className="product-shot__img"
                />
            </div>
            <figcaption className="product-shot__caption">{t(`${name}.caption`)}</figcaption>
        </figure>
    );
}
