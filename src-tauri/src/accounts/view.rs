//! What the user chose for the window.

use super::or_default;
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Layout {
    List,
    #[default]
    Grid,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Size {
    Small,
    #[default]
    Medium,
    Large,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct View {
    #[serde(deserialize_with = "or_default")]
    pub layout: Layout,
    pub centred: bool,
    #[serde(deserialize_with = "or_default")]
    pub size: Size,
    pub sidebar: bool,
    pub check_at_start: bool,
}

impl Default for View {
    fn default() -> Self {
        View { layout: Layout::default(), centred: true, size: Size::default(), sidebar: true, check_at_start: true }
    }
}
