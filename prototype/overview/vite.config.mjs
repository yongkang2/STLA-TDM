import { fileURLToPath } from "node:url";
import path from "node:path";
const root = fileURLToPath(new URL(".", import.meta.url));
const dependencies =
  process.env.STLA_TDM_PROTOTYPE_DEPENDENCIES ||
  path.resolve(root, "../../web/node_modules");
export default {
  root,
  base: "./",
  resolve: {
    alias: [
      {
        find: /^dayjs$/,
        replacement: path.join(dependencies, "dayjs/dayjs.min.js"),
      },
      {
        find: /^react\/jsx-runtime$/,
        replacement: path.join(dependencies, "react/jsx-runtime.js"),
      },
      {
        find: /^react$/,
        replacement: path.join(dependencies, "react/index.js"),
      },
      {
        find: /^react-dom\/client$/,
        replacement: path.join(dependencies, "react-dom/client.js"),
      },
      {
        find: /^antd$/,
        replacement: path.join(dependencies, "antd/es/index.js"),
      },
      { find: /^antd\//, replacement: path.join(dependencies, "antd/") },
      {
        find: /^@ant-design\/icons$/,
        replacement: path.join(dependencies, "@ant-design/icons/es/index.js"),
      },
    ],
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    assetsInlineLimit: 100000,
    cssCodeSplit: false,
  },
};
