/* Stand-alone page entry. An embedding page can set the relay with <html data-relay="...">. */
import { mountLiveViewer } from "./live-viewer.js";

mountLiveViewer(document.body, { relay: document.documentElement.dataset.relay || "" }).start();
