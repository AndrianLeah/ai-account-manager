//! What the user chose for the window.

use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Layout {
    List,
    Grid,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Size {
    Small,
    Medium,
    Large,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct View {
    pub layout: Layout,
    pub centred: bool,
    pub size: Size,
    pub sidebar: bool,
    pub check_at_start: bool,
}

impl Default for View {
    fn default() -> Self {
        View { layout: Layout::Grid, centred: true, size: Size::Medium, sidebar: true, check_at_start: true }
    }
}
