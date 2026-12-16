import { App as LifeyApp } from "../components/LifeyApp";
import { Providers } from "./providers";

export default function Home() {
  return (
    <Providers>
      <LifeyApp />
    </Providers>
  );
}
