// Screen layout of the heart and the message under it. Pure C (no Pebble SDK), so test/c can run it on the host.
#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

// A short message gets a large font; a long one a smaller heart and font, so more of it fits.
#define TOY_SHORT_MESSAGE_MAX 40

typedef enum {
  TOY_MESSAGE_NONE,
  TOY_MESSAGE_SHORT,
  TOY_MESSAGE_LONG,
} ToyMessageSize;

typedef struct { int16_t x, y; } ToyPoint;
typedef struct { int16_t x, y, w, h; } ToyRect;

#define TOY_HEART_BODY_POINTS 6

typedef struct {
  // The heart is two circles (the lobes) on top of a polygon that runs down to the tip.
  ToyPoint lobe_left, lobe_right;
  int16_t lobe_radius;
  ToyPoint body[TOY_HEART_BODY_POINTS];
  // Empty (w == 0) without a message.
  ToyRect text;
} ToyLayout;

ToyMessageSize toy_message_size(const char *message);

// width x height is the screen; round screens keep the text clear of the curved edge. The heart and the text are
// centred as one block when text_height (the message measured in the font and width it will be drawn with; 0 =
// unknown, use all the room) is less than the room under the heart.
void toy_layout(int16_t width, int16_t height, bool round, ToyMessageSize size, int16_t text_height, ToyLayout *out);
