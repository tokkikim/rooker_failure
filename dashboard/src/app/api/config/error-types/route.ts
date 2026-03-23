import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

const ERROR_TYPES_PATH = path.resolve(process.cwd(), '../error_types.json');

const DEFAULT = {
  types: [
    { name: '카메라',     patterns: ['카메라', 'Camera', 'AutoFocus'] },
    { name: '프린터',     patterns: ['프린터', 'Printer', 'printer', 'RIBBON'] },
    { name: '카드/결제',  patterns: ['카드리더기', '지폐인식기'] },
    { name: '이미지 서버',patterns: ['이미지 서버', 'Image%Server'] },
    { name: '시스템 오류',patterns: ['NullReference', 'Win32', 'UriFormat', 'Exception'] },
    { name: '네트워크',   patterns: ['네트워크', 'Network'] },
    { name: '접속 로그',  patterns: ['Connected', 'Reconnected'] },
  ],
};

function read() {
  if (!fs.existsSync(ERROR_TYPES_PATH)) return DEFAULT;
  try { return JSON.parse(fs.readFileSync(ERROR_TYPES_PATH, 'utf-8')); }
  catch { return DEFAULT; }
}

export async function GET() {
  return NextResponse.json(read());
}

export async function POST(req: Request) {
  const body = await req.json();
  if (!Array.isArray(body.types)) {
    return NextResponse.json({ error: 'types array required' }, { status: 400 });
  }
  fs.writeFileSync(ERROR_TYPES_PATH, JSON.stringify(body, null, 2), 'utf-8');
  return NextResponse.json(body);
}
