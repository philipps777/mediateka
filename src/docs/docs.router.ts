import { fileURLToPath } from "node:url";
import { Router } from "express";
import { getAbsoluteFSPath } from "swagger-ui-dist";

const OPENAPI_PATH = fileURLToPath(
  new URL("../../docs/openapi.yaml", import.meta.url),
);

// Only the files the page needs; the package also ships a demo page.
const SWAGGER_UI_FILES = [
  "swagger-ui.css",
  "swagger-ui-bundle.js",
  "swagger-ui-standalone-preset.js",
  "favicon-16x16.png",
  "favicon-32x32.png",
];

const swaggerUiRoot = getAbsoluteFSPath();

// Every asset is served by this router, so the page works offline.
// validatorUrl: null stops Swagger UI from loading a badge from swagger.io.
const PAGE = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Mediateka API</title>
    <link rel="stylesheet" href="/docs/swagger-ui.css" />
    <link rel="icon" type="image/png" href="/docs/favicon-32x32.png" sizes="32x32" />
    <link rel="icon" type="image/png" href="/docs/favicon-16x16.png" sizes="16x16" />
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="/docs/swagger-ui-bundle.js"></script>
    <script src="/docs/swagger-ui-standalone-preset.js"></script>
    <script>
      window.ui = SwaggerUIBundle({
        url: "/docs/openapi.yaml",
        dom_id: "#swagger-ui",
        presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
        layout: "StandaloneLayout",
        validatorUrl: null,
        tryItOutEnabled: true,
        withCredentials: true,
      });
    </script>
  </body>
</html>
`;

export const docsRouter = Router();

docsRouter.get("/", (_req, res) => {
  res.type("html").send(PAGE);
});

docsRouter.get("/openapi.yaml", (_req, res) => {
  res.type("application/yaml").sendFile(OPENAPI_PATH);
});

for (const file of SWAGGER_UI_FILES) {
  docsRouter.get(`/${file}`, (_req, res) => {
    res.sendFile(file, { root: swaggerUiRoot });
  });
}
