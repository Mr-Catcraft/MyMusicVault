use crate::models::{QueueState, RepeatMode, SavedSession};

use rand::seq::SliceRandom;

use std::collections::HashSet;

#[derive(Debug)]
pub struct PlaybackQueue {
    original: Vec<u64>,

    order: Vec<u64>,

    current: Option<u64>,

    shuffled: bool,

    full_library: bool,
}

impl PlaybackQueue {
    pub fn new() -> Self {
        Self {
            original: Vec::new(),

            order: Vec::new(),

            current: None,

            shuffled: false,

            full_library: true,
        }
    }

    pub fn restore(&mut self, session: &SavedSession, available: &[u64]) {
        self.original = session.original_queue.clone();

        self.order = session.queue.clone();

        self.current = session.current_track_id;

        self.shuffled = session.shuffle;

        self.full_library = session.full_library_queue;

        if self.original.is_empty() {
            self.original = available.to_vec();

            self.full_library = true;
        }

        if self.order.is_empty() {
            self.order = self.original.clone();
        }

        self.update_library(available);
    }

    pub fn replace(&mut self, ids: Vec<u64>, start_id: u64, shuffled: bool, full_library: bool) {
        let mut seen = HashSet::new();

        self.original = ids.into_iter().filter(|id| seen.insert(*id)).collect();

        self.order = self.original.clone();

        self.current = Some(start_id);

        self.shuffled = shuffled;

        self.full_library = full_library;

        if shuffled {
            self.shuffle_around_current();
        }
    }

    pub fn update_library(&mut self, available: &[u64]) {
        let available_set: HashSet<u64> = available.iter().copied().collect();

        self.original.retain(|id| available_set.contains(id));

        self.order.retain(|id| available_set.contains(id));

        if self.full_library {
            let existing: HashSet<u64> = self.original.iter().copied().collect();

            let mut additions: Vec<u64> = available
                .iter()
                .copied()
                .filter(|id| !existing.contains(id))
                .collect();

            self.original.extend(additions.iter().copied());

            if self.shuffled {
                additions.shuffle(&mut rand::thread_rng());
            }

            self.order.extend(additions);
        }

        if let Some(current) = self.current {
            if !self.order.contains(&current) {
                self.current = None;
            }
        }
    }

    fn shuffle_around_current(&mut self) {
        self.order = self.original.clone();

        if let Some(current) = self.current {
            self.order.retain(|id| *id != current);

            self.order.shuffle(&mut rand::thread_rng());

            if self.original.contains(&current) {
                self.order.insert(0, current);
            }
        } else {
            self.order.shuffle(&mut rand::thread_rng());
        }
    }

    pub fn set_shuffle(&mut self, enabled: bool) {
        if self.shuffled == enabled {
            return;
        }

        self.shuffled = enabled;

        if enabled {
            self.shuffle_around_current();
        } else {
            self.order = self.original.clone();
        }
    }

    pub fn set_current(&mut self, id: u64) {
        if self.contains(id) {
            self.current = Some(id);
        }
    }

    pub fn contains(&self, id: u64) -> bool {
        self.order.contains(&id)
    }

    pub fn current_index(&self) -> Option<usize> {
        let current = self.current?;

        self.order.iter().position(|id| *id == current)
    }

    pub fn first(&self) -> Option<u64> {
        self.order.first().copied()
    }

    pub fn next(&mut self, repeat: RepeatMode, automatic: bool) -> Option<u64> {
        if self.order.is_empty() {
            return None;
        }

        if automatic && repeat == RepeatMode::One {
            if self.current.is_some() {
                return self.current;
            }
        }

        let Some(index) = self.current_index() else {
            return self.first();
        };

        if index + 1 < self.order.len() {
            return self.order.get(index + 1).copied();
        }

        if automatic && repeat == RepeatMode::Off {
            return None;
        }

        if self.shuffled && self.order.len() > 1 {
            let previous = self.current;

            self.order.shuffle(&mut rand::thread_rng());

            if self.first() == previous {
                self.order.swap(0, 1);
            }
        }

        self.first()
    }

    pub fn previous(&self) -> Option<u64> {
        let index = self.current_index()?;

        if index == 0 {
            return self.order.last().copied();
        }

        self.order.get(index - 1).copied()
    }

    pub fn snapshot(&self) -> QueueState {
        QueueState {
            tracks: self.order.clone(),

            current_index: self.current_index(),
        }
    }

    pub fn save_into(&self, session: &mut SavedSession) {
        session.queue = self.order.clone();

        session.original_queue = self.original.clone();

        session.full_library_queue = self.full_library;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stops_at_end() {
        let mut queue = PlaybackQueue::new();

        queue.replace(vec![1, 2, 3], 3, false, true);

        assert_eq!(queue.next(RepeatMode::Off, true), None);
    }

    #[test]
    fn repeat_one() {
        let mut queue = PlaybackQueue::new();

        queue.replace(vec![1, 2, 3], 2, false, true);

        assert_eq!(queue.next(RepeatMode::One, true), Some(2));
    }

    #[test]
    fn repeat_all() {
        let mut queue = PlaybackQueue::new();

        queue.replace(vec![1, 2, 3], 3, false, true);

        assert_eq!(queue.next(RepeatMode::All, true), Some(1));
    }

    #[test]
    fn shuffle_preserves_current() {
        let mut queue = PlaybackQueue::new();

        queue.replace(vec![1, 2, 3, 4], 2, true, true);

        assert_eq!(queue.first(), Some(2));

        let unique: HashSet<u64> = queue.order.iter().copied().collect();

        assert_eq!(unique.len(), 4);

        queue.set_shuffle(false);

        assert_eq!(queue.order, vec![1, 2, 3, 4]);
    }

    #[test]
    fn custom_queue_does_not_import_new_tracks() {
        let mut queue = PlaybackQueue::new();

        queue.replace(vec![1, 2], 1, false, false);

        queue.update_library(&[1, 2, 3, 4]);

        assert_eq!(queue.order, vec![1, 2]);
    }
}
