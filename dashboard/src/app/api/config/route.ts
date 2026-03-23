import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

const CONFIG_PATH = path.resolve(process.cwd(), '../scraper_config.json');

function readConfig() {
  if (!fs.existsSync(CONFIG_PATH)) {
    return { channels: [], max_iterations: 100, load_wait: 2.5, python_cmd: 'python' };
  }
  return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
}

export async function GET() {
  return NextResponse.json(readConfig());
}

export async function POST(req: Request) {
  const body = await req.json();
  const current = readConfig();
  const updated = { ...current, ...body };
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(updated, null, 2), 'utf-8');
  return NextResponse.json(updated);
}
