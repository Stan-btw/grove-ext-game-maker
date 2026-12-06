import { describe, expect, it } from 'vitest';
import { getLanguageExtension } from '../../src/renderer/src/features/anansi/components/helpers';

describe('getLanguageExtension — newly highlighted languages', () => {
  it('returns an extension for Rust files', () => {
    expect(getLanguageExtension('main.rs')).not.toBeNull();
  });

  it('returns an extension for TOML files', () => {
    expect(getLanguageExtension('Cargo.toml')).not.toBeNull();
  });

  it('returns an extension for YAML files', () => {
    expect(getLanguageExtension('conf.yml')).not.toBeNull();
    expect(getLanguageExtension('conf.yaml')).not.toBeNull();
  });

  it('returns an extension for shell scripts', () => {
    expect(getLanguageExtension('deploy.sh')).not.toBeNull();
    expect(getLanguageExtension('deploy.bash')).not.toBeNull();
    expect(getLanguageExtension('deploy.zsh')).not.toBeNull();
  });

  it('returns null for unknown extensions', () => {
    expect(getLanguageExtension('archive.xyz')).toBeNull();
  });
});
