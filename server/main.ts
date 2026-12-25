/** 중계 서버를 이 컴퓨터에서 켠다: npm run relay */
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { claudeWriter, DEFAULT_MODEL } from './claude.ts';
import { fileLedger } from './file-ledger.ts';
import { nodeServer } from './node.ts';
import { relay } from './relay.ts';

const { ANTHROPIC_API_KEY, MODEL = DEFAULT_MODEL, DAILY_USD = '1', PORT = '8787' } = process.env;
if (!ANTHROPIC_API_KEY) {
  console.error('ANTHROPIC_API_KEY 가 없습니다. .env.example 을 .env 로 복사하고 키를 적어 주세요.');
  process.exit(1);
}

const file = fileURLToPath(new URL('../logs/calls.jsonl', import.meta.url));
const client = new Anthropic();
const ledger = fileLedger(file, Number(DAILY_USD));
nodeServer(relay((prompts) => claudeWriter(client, MODEL, ledger, prompts))).listen(Number(PORT), '127.0.0.1', () => {
  console.log(`켜졌습니다: http://127.0.0.1:${PORT} (${MODEL}, 하루 $${DAILY_USD}까지)\n기록: ${file}`);
});
