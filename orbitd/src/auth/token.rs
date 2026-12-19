use anyhow::{bail, Context};
use rand::RngCore;
use std::{
    fs::{self, OpenOptions},
    io::Write,
    os::unix::fs::{OpenOptionsExt, PermissionsExt},
    path::Path,
};
use subtle::ConstantTimeEq;

#[derive(Clone)]
pub struct TokenConfig {
    token: String,
}

impl TokenConfig {
    pub fn load_or_create(path: &Path) -> anyhow::Result<Self> {
        if !path.exists() {
            let mut bytes = [0u8; 32];
            rand::rng().fill_bytes(&mut bytes);
            let token = format!(
                "orbit_{}",
                base64::Engine::encode(&base64::engine::general_purpose::URL_SAFE_NO_PAD, bytes)
            );
            match OpenOptions::new()
                .write(true)
                .create_new(true)
                .mode(0o600)
                .open(path)
            {
                Ok(mut file) => file
                    .write_all(format!("{token}\n").as_bytes())
                    .context("write token file")?,
                Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {}
                Err(error) => return Err(error).context("create token file"),
            }
        }
        let mut file = OpenOptions::new()
            .read(true)
            .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
            .open(path)?;
        let metadata = file.metadata()?;
        if !metadata.is_file() {
            bail!("token path is not a regular file: {}", path.display());
        }
        if metadata.permissions().mode() & 0o077 != 0 {
            file.set_permissions(fs::Permissions::from_mode(0o600))
                .context("restrict token file permissions")?;
        }
        let mut token = String::new();
        std::io::Read::read_to_string(&mut file, &mut token)?;
        let token = token.trim().to_string();
        if token.is_empty() {
            bail!("token file is empty: {}", path.display());
        }
        Ok(Self { token })
    }

    pub fn validate_header(&self, header: Option<&str>) -> bool {
        let Some(header) = header else { return false };
        let Some(token) = header.strip_prefix("Bearer ") else {
            return false;
        };
        bool::from(token.as_bytes().ct_eq(self.token.as_bytes()))
    }
}
