import { Discovery,type Params } from "@/components/discovery";
export default async function Home({searchParams}:{searchParams:Promise<Params>}) {
  return <>
    <link rel="preload" as="image" href="/library.webp" fetchPriority="high"/>
    <Discovery params={await searchParams}/>
  </>;
}
