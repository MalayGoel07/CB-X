import { useEffect, useState } from "react";

// Keep in sync with --drawer-ms in index.css.
const CLOSE_MS = 300;

/**
 * Animated side drawer shared by every panel.
 *
 * - `panel` is the key of the panel to show, or null to close.
 * - `panels` maps a key to the element to render.
 * - Opening and closing animate the drawer's width, so the chat area glides
 *   instead of snapping; the panel itself is fixed-width and never reflows.
 * - Switching between panels while open swaps the content in place with a fade.
 * - On phones the drawer becomes a full-screen sheet that slides in.
 */
export default function Drawer({ side = "left", panel, panels, width = 360 }) {
  const [shown, setShown] = useState(panel);
  const [closing, setClosing] = useState(false);

  // Adjust state while rendering (React's documented pattern for derived state).
  if (panel && (panel !== shown || closing)) {
    setShown(panel);
    setClosing(false);
  } else if (!panel && shown && !closing) {
    setClosing(true);
  }

  // Unmount once the close animation has finished.
  useEffect(() => {
    if (!closing) return undefined;
    const id = setTimeout(() => {
      setShown(null);
      setClosing(false);
    }, CLOSE_MS);
    return () => clearTimeout(id);
  }, [closing]);

  if (!shown) return null;

  return (
    <div
      className="drawer"
      data-side={side}
      data-state={closing ? "closing" : "open"}
      style={{ "--drawer-w": `${width}px` }}
    >
      <div key={shown} className="drawer-content">
        {panels[shown]}
      </div>
    </div>
  );
}
