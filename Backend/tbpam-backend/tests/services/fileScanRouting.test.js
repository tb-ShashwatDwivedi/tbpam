import { describe, expect, it, test } from '@jest/globals';
import {
  isAntimalwareCovered,
  selectScanRoute,
} from '../../src/helpers/fileScanRouting.js';

describe('isAntimalwareCovered', () => {
  it.each([
    '.txt',
    '.gz',
    '.bz2',
    '.xz',
    '.tar',
    '.zip',
    '.7z',
    '.cpio',
    '.uue',
  ])('returns true for %s extension', (ext) => {
    expect(isAntimalwareCovered(`sample${ext}`)).toBe(true);
    expect(isAntimalwareCovered(`sample${ext.toUpperCase()}`)).toBe(true);
  });

  it('returns false for uncovered extensions', () => {
    expect(isAntimalwareCovered('report.pdf')).toBe(false);
    expect(isAntimalwareCovered('payload.bin')).toBe(false);
  });

  it('handles path-like and extensionless names safely', () => {
    expect(isAntimalwareCovered('/var/data/archive.zip')).toBe(true);
    expect(isAntimalwareCovered('C:\\Users\\file.txt')).toBe(true);
    expect(isAntimalwareCovered('README')).toBe(false);
    expect(isAntimalwareCovered('.gitignore')).toBe(false);
  });

  it('handles missing or invalid filenames safely', () => {
    expect(isAntimalwareCovered(undefined)).toBe(false);
    expect(isAntimalwareCovered(null)).toBe(false);
    expect(isAntimalwareCovered('')).toBe(false);
  });
});

describe('selectScanRoute', () => {
  test.each([
    ['file.zip', true, true, 'antimalware'],
    ['file.pdf', true, true, 'antimalware'],
    ['file.pdf', false, true, 'sandbox'],
    ['file.txt', false, true, 'sandbox'],
    ['file.zip', false, true, 'sandbox'],
    ['file.pdf', true, false, 'antimalware'],
    ['file.pdf', false, false, 'bypass'],
  ])('%s with AV=%s sandbox=%s starts at %s', (fileName, hasAntimalware, hasSandbox, route) => {
    expect(selectScanRoute({ fileName, hasAntimalware, hasSandbox })).toBe(route);
  });

  it('routes antimalware first regardless of extension casing when AV is active', () => {
    expect(selectScanRoute({ fileName: 'FILE.PDF', hasAntimalware: true, hasSandbox: true })).toBe(
      'antimalware',
    );
    expect(selectScanRoute({ fileName: 'ARCHIVE.ZIP', hasAntimalware: true, hasSandbox: false })).toBe(
      'antimalware',
    );
  });

  it('routes uncovered uppercase files to sandbox without AV when sandbox exists', () => {
    expect(selectScanRoute({ fileName: 'FILE.PDF', hasAntimalware: false, hasSandbox: true })).toBe(
      'sandbox',
    );
  });

  it('routes AV-covered extensions to sandbox when AV is inactive', () => {
    expect(selectScanRoute({ fileName: 'FILE.TXT', hasAntimalware: false, hasSandbox: true })).toBe(
      'sandbox',
    );
    expect(selectScanRoute({ fileName: 'ARCHIVE.ZIP', hasAntimalware: false, hasSandbox: true })).toBe(
      'sandbox',
    );
  });

  it('handles missing filenames without throwing', () => {
    expect(selectScanRoute({ fileName: undefined, hasAntimalware: true, hasSandbox: true })).toBe(
      'antimalware',
    );
    expect(selectScanRoute({ fileName: null, hasAntimalware: false, hasSandbox: true })).toBe(
      'sandbox',
    );
    expect(selectScanRoute({ fileName: '', hasAntimalware: false, hasSandbox: false })).toBe(
      'bypass',
    );
  });
});
