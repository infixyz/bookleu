import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";

const target = process.env.TEST_DB_CONTAINER
  ? ["docker", "exec", "-i", process.env.TEST_DB_CONTAINER, "psql", "-U", "postgres"]
  : ["psql", process.env.TEST_DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres"];

function start(sql) {
  const child = spawn(target[0], [...target.slice(1), "-qAt", "-v", "ON_ERROR_STOP=1"], { stdio: ["pipe", "pipe", "pipe"] });
  let output = "", errors = "";
  child.stdout.setEncoding("utf8").on("data", data => { output += data; });
  child.stderr.setEncoding("utf8").on("data", data => { errors += data; });
  child.stdin.on("error", () => {});
  child.stdin.end(sql);
  return { child, done: once(child, "close").then(([code]) => ({ code, output, errors })) };
}

async function run(sql) {
  const result = await start(sql).done;
  assert.equal(result.code, 0, result.errors);
  return result.output.trim();
}

const [owner, first, second, book, listing] = Array.from({ length: 5 }, () => randomUUID());
const users = [owner, first, second];
const actor = id => `set local role authenticated; set local request.jwt.claim.sub = '${id}';`;
const setup = `
begin;
insert into auth.users(id,email,raw_user_meta_data) values
${users.map(id => `('${id}','${id}@bookden.test','{}')`).join(",")};
update profiles set username='test_'||left(replace(id::text,'-',''),18) where id in (${users.map(id=>`'${id}'`).join(",")});
insert into books(id,title,authors) values('${book}','Concurrency fixture',array['Integration tests']);
insert into book_listings(id,book_id,owner_id,condition,offers,price,pickup_id)
values('${listing}','${book}','${owner}','good',array['sale']::offer_kind[],300,'thamel');
${actor(first)}
select create_request('${listing}','sale');
reset role;
${actor(second)}
select create_request('${listing}','sale');
commit;`;
const requests = (await run(setup)).split("\n");
assert.equal(requests.length, 2);
try {
  const accept = id => `select advance_request('${id}','accept');`;
  const winner = start(`begin; ${actor(owner)} ${accept(requests[0])} select pg_sleep(1.5); commit;`);
  const locked = await Promise.race([
    once(winner.child.stdout, "data").then(([data]) => String(data).includes("accepted")),
    winner.done.then(() => false),
  ]);
  assert.equal(locked, true, "First session reserved the listing while its transaction is open");
  const loser = start(`begin; ${actor(owner)} ${accept(requests[1])} commit;`);
  const [a, b] = await Promise.all([winner.done, loser.done]);
  assert.equal(a.code, 0, a.errors);
  assert.notEqual(b.code, 0);
  assert.match(b.errors, /no longer available/);
  const persisted = await run(`select count(*) from transactions t join requests r on r.id=t.request_id where r.listing_id='${listing}' and t.status='accepted';`);
  assert.equal(persisted, "1");
  console.log("Concurrent reservation passed. Exactly one sale was accepted.");
} finally {
  await run(`begin;
  delete from conversations where transaction_id in (select id from transactions where request_id in(select id from requests where listing_id='${listing}'));
  delete from transaction_events where request_id in(select id from requests where listing_id='${listing}');
  delete from transactions where request_id in(select id from requests where listing_id='${listing}');
  delete from requests where listing_id='${listing}';
  delete from book_listings where id='${listing}';
  delete from books where id='${book}';
  delete from auth.users where id in (${users.map(id=>`'${id}'`).join(",")});
  commit;`);
}
