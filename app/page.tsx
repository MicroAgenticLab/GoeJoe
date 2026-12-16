import Link from "next/link";
import Workspace from "@/components/Workspace";
import { metadata as loadMetadata } from "@/lib/data";
import { analyze } from "@/lib/analysis";
import { defaults } from "@/lib/model";
function initialWorkspace() {
  try {
    return {
      meta: loadMetadata(),
      initial: analyze("coffee_shop", 1, defaults),
    };
  } catch (e) {
    console.error(e);
    return null;
  }
}
export default function Home() {
  const props = initialWorkspace();
  return props ? (
    <Workspace {...props} />
  ) : (
    <main>
      <h1>Regional data unavailable</h1>
      <p>
        The Austin extract could not be loaded. Retry after the dataset has been
        published.
      </p>
      <Link href="/">Retry</Link>
    </main>
  );
}
