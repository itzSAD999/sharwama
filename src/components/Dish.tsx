import { FoodArt } from "./FoodArt";

/** A dish picture: the real photo when there is one, else the illustration. */
export function Dish({
  item,
  className,
  eager,
}: {
  item: { name: string; art: string; imageUrl?: string; tint: string };
  className?: string;
  eager?: boolean;
}) {
  return (
    <div className={`dish t-${item.tint} ${className ?? ""}`}>
      {item.imageUrl ? (
        // Plain <img>: small, cached by the browser, no server-side fetching.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.imageUrl} alt={item.name} loading={eager ? "eager" : "lazy"} decoding="async" />
      ) : (
        <FoodArt kind={item.art} className="art" />
      )}
    </div>
  );
}
