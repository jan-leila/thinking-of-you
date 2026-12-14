// Host test of src/c/toy_layout.c (compiled and run by test/c-layout.test.js).
#include <assert.h>
#include <stdio.h>
#include <string.h>

#include "toy_layout.h"

static const struct { const char *name; int16_t w, h; bool round; } SCREENS[] = {
  { "aplite/basalt/diorite", 144, 168, false },
  { "chalk", 180, 180, true },
  { "emery", 200, 228, false },
};
#define N_SCREENS (sizeof(SCREENS) / sizeof(SCREENS[0]))

static int16_t heart_bottom(const ToyLayout *l) { return l->body[1].y; }
static int16_t heart_top(const ToyLayout *l) { return (int16_t)(l->lobe_left.y - l->lobe_radius); }

static void test_message_size(void) {
  char text[TOY_SHORT_MESSAGE_MAX + 2];
  assert(toy_message_size(NULL) == TOY_MESSAGE_NONE);
  assert(toy_message_size("") == TOY_MESSAGE_NONE);
  assert(toy_message_size("hi") == TOY_MESSAGE_SHORT);
  memset(text, 'a', sizeof(text));
  text[TOY_SHORT_MESSAGE_MAX] = '\0';
  assert(toy_message_size(text) == TOY_MESSAGE_SHORT);
  text[TOY_SHORT_MESSAGE_MAX] = 'a';
  text[TOY_SHORT_MESSAGE_MAX + 1] = '\0';
  assert(toy_message_size(text) == TOY_MESSAGE_LONG);
}

static void test_heart_alone_is_centred(void) {
  for (size_t i = 0; i < N_SCREENS; i++) {
    ToyLayout l;
    toy_layout(SCREENS[i].w, SCREENS[i].h, SCREENS[i].round, TOY_MESSAGE_NONE, 0, &l);
    assert(l.text.w == 0 && l.text.h == 0);
    int above = heart_top(&l), below = SCREENS[i].h - heart_bottom(&l);
    assert(above - below >= -1 && above - below <= 1);
    assert(l.body[1].x == SCREENS[i].w / 2);
  }
}

static void test_heart_is_symmetric_and_on_screen(void) {
  for (size_t i = 0; i < N_SCREENS; i++) {
    for (int size = TOY_MESSAGE_NONE; size <= TOY_MESSAGE_LONG; size++) {
      ToyLayout l;
      int cx = SCREENS[i].w / 2;
      toy_layout(SCREENS[i].w, SCREENS[i].h, SCREENS[i].round, (ToyMessageSize)size, 0, &l);
      assert(l.lobe_radius > 0);
      assert(cx - l.lobe_left.x == l.lobe_right.x - cx);
      assert(l.lobe_left.y == l.lobe_right.y);
      assert(cx - l.body[0].x == l.body[2].x - cx);
      assert(l.body[0].y == l.body[2].y);
      // the lobes touch in the middle, where the body's notch is
      assert(l.body[4].x == cx && l.body[4].y == l.lobe_left.y);
      assert(heart_top(&l) >= 0);
      assert(l.lobe_left.x - l.lobe_radius >= 0);
      assert(l.lobe_right.x + l.lobe_radius <= SCREENS[i].w);
      assert(heart_bottom(&l) <= SCREENS[i].h);
      // the sides meet the lobes below their centres and inside their outer edge
      assert(l.body[0].y > l.lobe_left.y && l.body[0].y < heart_bottom(&l));
      assert(l.body[0].x > l.lobe_left.x - l.lobe_radius && l.body[0].x < l.lobe_left.x);
    }
  }
}

static void test_text_sits_under_the_heart(void) {
  for (size_t i = 0; i < N_SCREENS; i++) {
    for (int size = TOY_MESSAGE_SHORT; size <= TOY_MESSAGE_LONG; size++) {
      ToyLayout l;
      toy_layout(SCREENS[i].w, SCREENS[i].h, SCREENS[i].round, (ToyMessageSize)size, 0, &l);
      assert(l.text.y >= heart_bottom(&l));
      assert(l.text.x >= 0 && l.text.w > 0 && l.text.h > 0);
      assert(l.text.x + l.text.w <= SCREENS[i].w);
      assert(l.text.y + l.text.h <= SCREENS[i].h);
      // centred horizontally
      assert(l.text.x == SCREENS[i].w - (l.text.x + l.text.w));
      // room for at least two lines of the smallest font used (18 px, 22 px line height)
      assert(l.text.h >= 44);
    }
  }
}

static void test_long_messages_get_more_room(void) {
  for (size_t i = 0; i < N_SCREENS; i++) {
    ToyLayout s, l;
    toy_layout(SCREENS[i].w, SCREENS[i].h, SCREENS[i].round, TOY_MESSAGE_SHORT, 0, &s);
    toy_layout(SCREENS[i].w, SCREENS[i].h, SCREENS[i].round, TOY_MESSAGE_LONG, 0, &l);
    assert(l.lobe_radius < s.lobe_radius);
    assert(l.text.h > s.text.h);
  }
}

static void test_round_screens_inset_the_text(void) {
  ToyLayout rect, round;
  toy_layout(180, 180, false, TOY_MESSAGE_SHORT, 0, &rect);
  toy_layout(180, 180, true, TOY_MESSAGE_SHORT, 0, &round);
  assert(round.text.x > rect.text.x);
  assert(round.text.y + round.text.h < rect.text.y + rect.text.h);
}

static void test_heart_and_text_are_centred_together(void) {
  for (size_t i = 0; i < N_SCREENS; i++) {
    ToyLayout l;
    toy_layout(SCREENS[i].w, SCREENS[i].h, SCREENS[i].round, TOY_MESSAGE_SHORT, 24, &l);
    assert(l.text.h == 24);
    int above = heart_top(&l), below = SCREENS[i].h - (l.text.y + l.text.h);
    assert(above - below >= -1 && above - below <= 1);
    assert(l.text.y >= heart_bottom(&l));
  }
}

int main(void) {
  test_heart_and_text_are_centred_together();
  test_message_size();
  test_heart_alone_is_centred();
  test_heart_is_symmetric_and_on_screen();
  test_text_sits_under_the_heart();
  test_long_messages_get_more_room();
  test_round_screens_inset_the_text();
  printf("toy_layout: ok\n");
  return 0;
}
