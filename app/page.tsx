import { Discovery,type Params } from "@/components/discovery";
export default async function Home({searchParams}:{searchParams:Promise<Params>}) {
  return <Discovery params={await searchParams}/>;
}
