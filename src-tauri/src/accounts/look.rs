//! How an account looks: an avatar (a picture, or the initials) and a colour.

use serde::{Deserialize, Deserializer, Serialize};
use std::sync::LazyLock;

/// The avatar of an account that shows the first letters of its name instead of a picture.
pub const INITIALS: &str = "initials";

/// A colour always on offer. They come from the design system.
#[derive(Debug, Serialize, Deserialize)]
pub struct Colour {
    name: String,
    pub value: String,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Character,
    Abstract,
}

/// A picture in `ui/avatars`, with the colour it comes with.
#[derive(Debug, Serialize, Deserialize)]
pub struct Avatar {
    pub id: String,
    pub kind: Kind,
    pub colour: String,
}

pub static COLOURS: LazyLock<Vec<Colour>> = LazyLock::new(|| serde_json::from_str(include_str!("../../../ui/colours.json")).unwrap_or_default());
pub static AVATARS: LazyLock<Vec<Avatar>> = LazyLock::new(|| serde_json::from_str(include_str!("../../../ui/avatars.json")).unwrap_or_default());

/// Six digits and nothing else: it ends up in the window's styles.
pub fn is_colour(text: &str) -> bool {
    text.len() == 7 && text.starts_with('#') && text[1..].bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Look {
    /// One of the avatars, or the initials.
    pub avatar: String,
    /// As `#rrggbb`, in small letters. None: the one the avatar comes with.
    #[serde(deserialize_with = "text_or_nothing")]
    pub colour: Option<String>,
}

/// Anything else than a text counts as no colour, so that one odd value doesn't cost an account.
fn text_or_nothing<'de, D: Deserializer<'de>>(from: D) -> Result<Option<String>, D::Error> {
    Ok(serde_json::Value::deserialize(from)?.as_str().map(String::from))
}

impl Look {
    fn picture(&self) -> Option<&'static Avatar> {
        AVATARS.iter().find(|a| a.id == self.avatar)
    }

    pub fn check(&self) -> Result<(), String> {
        let initials = self.avatar == INITIALS;
        if !initials && self.picture().is_none() {
            return Err("This avatar isn't there any more. Choose another.".into());
        }
        match &self.colour {
            Some(colour) if !is_colour(colour) => Err("Write the colour as six digits, for example #7fadd9.".into()),
            None if initials => Err("Choose a colour for the initials.".into()),
            _ => Ok(()),
        }
    }

    pub fn shown_colour(&self) -> Option<&str> {
        self.colour.as_deref().or_else(|| self.picture().map(|a| a.colour.as_str()))
    }

    /// The character that the fewest of these have, in the colour that the fewest have.
    pub fn free<'a>(taken: impl Iterator<Item = &'a Look>) -> Look {
        let taken: Vec<&Look> = taken.collect();
        let times = |avatar: &Avatar| {
            let same = taken.iter().filter(|l| l.avatar == avatar.id).count();
            let same_colour = taken.iter().filter(|l| l.shown_colour() == Some(&avatar.colour)).count();
            (same, same_colour)
        };
        let characters = AVATARS.iter().filter(|a| a.kind == Kind::Character);
        characters.min_by_key(|a| times(a)).map(|a| Look { avatar: a.id.clone(), colour: None }).unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;
    use std::path::Path;

    fn look(avatar: &str, colour: Option<&str>) -> Look {
        Look { avatar: avatar.into(), colour: colour.map(String::from) }
    }

    #[test]
    fn every_avatar_is_a_drawing_in_a_colour_on_offer() {
        let ids: HashSet<_> = AVATARS.iter().map(|a| a.id.as_str()).collect();
        assert_eq!((ids.len(), COLOURS.len()), (56, 12));
        assert!(!ids.contains(INITIALS));
        assert!(COLOURS.iter().all(|c| is_colour(&c.value) && !c.name.is_empty()));
        for avatar in AVATARS.iter() {
            let file = Path::new(env!("CARGO_MANIFEST_DIR")).join(format!("../ui/avatars/{}.svg", avatar.id));
            let picture = std::fs::read_to_string(file).expect("its picture");
            assert!(!picture.contains("<script") && !picture.contains("href="), "{} is only a drawing", avatar.id);
            assert!(COLOURS.iter().any(|c| c.value == avatar.colour), "{}", avatar.id);
        }
    }

    #[test]
    fn only_what_is_on_offer_and_real_colours_pass() {
        for fine in [look("fox", None), look("orbit", Some("#12ab9f")), look(INITIALS, Some("#000000"))] {
            assert!(fine.check().is_ok(), "{fine:?}");
        }
        for wrong in ["../../secret", "", "Fox"] {
            assert!(look(wrong, Some("#12ab9f")).check().is_err(), "{wrong}");
        }
        for wrong in ["", "#fff", "#12AB9F", "red", "#12345é", "#000000;x:1", "url(x)"] {
            assert!(look("cat", Some(wrong)).check().is_err(), "{wrong}");
        }
        assert!(look(INITIALS, None).check().is_err(), "initials have no colour of their own");
    }

    #[test]
    fn a_picture_brings_its_own_colour() {
        let fox = AVATARS.iter().find(|a| a.id == "fox").unwrap();
        assert_eq!(look("fox", None).shown_colour(), Some(fox.colour.as_str()));
        assert_eq!(look("fox", Some("#12ab9f")).shown_colour(), Some("#12ab9f"));
        let odd: Look = serde_json::from_str(r#"{"avatar":"fox","colour":7}"#).unwrap();
        assert_eq!(odd, look("fox", None));
    }

    #[test]
    fn free_looks_differ_until_the_characters_run_out() {
        let mut taken: Vec<Look> = vec![];
        for _ in 0..41 {
            taken.push(Look::free(taken.iter()));
        }
        let colours: HashSet<_> = taken[..8].iter().map(|l| l.shown_colour().unwrap()).collect();
        assert_eq!(colours.len(), 8, "the first eight are in eight colours");
        let characters: HashSet<_> = taken[..40].iter().map(|l| l.avatar.as_str()).collect();
        assert_eq!(characters.len(), 40);
        assert!(taken.iter().all(|l| l.check().is_ok()));
    }
}
