import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // v2: la página de administración de alquileres pasó a /servicios/alquileres.
  redirects() {
    return [
      {
        source: "/servicios/administracion",
        destination: "/servicios/alquileres",
        permanent: true,
      },
    ];
  },
  // Cuadros del recorrido de la home: versionados por carpeta (v1, v2…),
  // así que se pueden cachear sin vencimiento.
  headers() {
    return [
      {
        source: "/recorrido/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cdn.sanity.io",
      },
    ],
  },
};

export default nextConfig;
