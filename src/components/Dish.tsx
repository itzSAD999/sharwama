import { FoodArt } from "./FoodArt";

// Background-free versions of the stock photos (public/images/cut). A photo the
// owner uploads has none, so its card falls back to the soft-faded photo.
const CUTOUTS: Record<string, string> = {
  "/images/menu/chicken.jpg": "/images/cut/chicken.webp",
  "/images/menu/beef.jpg": "/images/cut/beef.webp",
  "/images/menu/sausage.jpg": "/images/cut/sausage.webp",
  "/images/menu/fries.jpg": "/images/cut/fries.webp",
  "/images/menu/loaded-fries.jpg": "/images/cut/loaded-fries.webp",
  "/images/menu/cola.jpg": "/images/cut/cola.webp",
  "/images/menu/sobolo.jpg": "/images/cut/sobolo.webp",
};

/** A dish picture: the real photo when there is one, else the illustration. `cutout` prefers the background-free version. */
export function Dish({
  item,
  className,
  eager,
  cutout,
}: {
  item: { name: string; art: string; imageUrl?: string; tint: string };
  className?: string;
  eager?: boolean;
  cutout?: boolean;
}) {
  const cut = cutout && item.imageUrl ? CUTOUTS[item.imageUrl] : undefined;
  return (
    <div className={`dish t-${item.tint} ${cut ? "is-cut" : ""} ${className ?? ""}`}>
      {item.imageUrl ? (
        // Plain <img>: small, cached by the browser, no server-side fetching.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cut ?? item.imageUrl} alt={item.name} loading={eager ? "eager" : "lazy"} decoding="async" />
      ) : (
        <FoodArt kind={item.art} className="art" />
      )}
    </div>
  );
}
