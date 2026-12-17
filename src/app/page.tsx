import { LifeyClient } from "./lifey-client";
import { Providers } from "./providers";

export default function Home() {
  return (
    <Providers>
      <LifeyClient />
    </Providers>
  );
}
