/** 중계 서버를 수파베이스에서 돌린다. 하는 일은 server/ 의 코드가 모두 하고, 여기서는 잇기만 한다. */
import process from 'node:process';
import Anthropic from '@anthropic-ai/sdk';
import postgres from 'postgres';
import { claudeWriter, DEFAULT_MODEL } from '../../../server/claude.ts';
import { dbLedger } from '../../../server/db-ledger.ts';
import { relay } from '../../../server/relay.ts';

// SUPABASE_DB_URL 은 수파베이스가 넣어 주고, ANTHROPIC_API_KEY 는 Anthropic 이 스스로 읽는다
const { SUPABASE_DB_URL, MODEL = DEFAULT_MODEL, DAILY_USD = '1' } = process.env;

const client = new Anthropic();
const ledger = dbLedger(postgres(SUPABASE_DB_URL!, { max: 1, prepare: false }), Number(DAILY_USD));

export default { fetch: relay((prompts) => claudeWriter(client, MODEL, ledger, prompts)) };
