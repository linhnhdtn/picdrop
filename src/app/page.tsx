import { connection } from "next/server";
import { PicDropApp } from "@/components/PicDropApp";

export default async function Home() {
  await connection(); // render per request so every response gets a fresh CSP nonce
  return <PicDropApp />;
}
