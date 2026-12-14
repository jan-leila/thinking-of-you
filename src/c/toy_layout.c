#include "toy_layout.h"

#include <string.h>

ToyMessageSize toy_message_size(const char *message) {
  size_t len = message ? strlen(message) : 0;
  if (len == 0) return TOY_MESSAGE_NONE;
  return len <= TOY_SHORT_MESSAGE_MAX ? TOY_MESSAGE_SHORT : TOY_MESSAGE_LONG;
}

// With lobes of radius r centred r either side of the middle and the tip 3.5 r below the top, the straight
// sides touch the lobes at (+-1.724 r, 1.690 r). The heart is 4 r wide and 3.5 r high.
#define TANGENT_X_MILLI 1724
#define TANGENT_Y_MILLI 1690
#define HEART_HEIGHT_HALVES 7

static int16_t heart_height(int16_t r) {
  return (int16_t)(r * HEART_HEIGHT_HALVES / 2);
}

void toy_layout(int16_t width, int16_t height, bool round, ToyMessageSize size, int16_t text_height, ToyLayout *out) {
  int16_t r, top;
  switch (size) {
    case TOY_MESSAGE_SHORT:
      r = (int16_t)(width * 10 / 100);
      top = (int16_t)(height * (round ? 12 : 6) / 100);
      break;
    case TOY_MESSAGE_LONG:
      r = (int16_t)(width * 7 / 100);
      top = (int16_t)(height * (round ? 10 : 5) / 100);
      break;
    case TOY_MESSAGE_NONE:
    default:
      r = (int16_t)(width * 15 / 100);
      top = (int16_t)((height - heart_height(r)) / 2);
      break;
  }
  int16_t cx = (int16_t)(width / 2);
  int16_t tx = (int16_t)(r * TANGENT_X_MILLI / 1000);
  int16_t ty = (int16_t)(r * TANGENT_Y_MILLI / 1000);

  out->lobe_radius = r;
  out->lobe_left = (ToyPoint){ (int16_t)(cx - r), (int16_t)(top + r) };
  out->lobe_right = (ToyPoint){ (int16_t)(cx + r), (int16_t)(top + r) };
  out->body[0] = (ToyPoint){ (int16_t)(cx - tx), (int16_t)(top + ty) };
  out->body[1] = (ToyPoint){ cx, (int16_t)(top + heart_height(r)) };
  out->body[2] = (ToyPoint){ (int16_t)(cx + tx), (int16_t)(top + ty) };
  out->body[3] = out->lobe_right;
  out->body[4] = (ToyPoint){ cx, (int16_t)(top + r) };
  out->body[5] = out->lobe_left;

  if (size == TOY_MESSAGE_NONE) {
    out->text = (ToyRect){ 0, 0, 0, 0 };
    return;
  }
  int16_t inset = round ? (int16_t)(width * 14 / 100) : 4;
  int16_t bottom = round ? (int16_t)(height * 12 / 100) : 2;
  int16_t room = (int16_t)(height - top - heart_height(r) - 2 - bottom);
  // The heart and the text under it are centred together; text_height (the measured height of the message,
  // 0 = unknown) never takes more than the room a long message has from the top margin down.
  int16_t text_h = (text_height > 0 && text_height < room) ? text_height : room;
  int16_t block = (int16_t)(heart_height(r) + 2 + text_h);
  int16_t new_top = (int16_t)((height - block) / 2);
  if (new_top > top) {
    int16_t dy = (int16_t)(new_top - top);
    out->lobe_left.y += dy;
    out->lobe_right.y += dy;
    for (int i = 0; i < TOY_HEART_BODY_POINTS; i++) out->body[i].y += dy;
    top = new_top;
  }
  int16_t y = (int16_t)(top + heart_height(r) + 2);
  out->text = (ToyRect){ inset, y, (int16_t)(width - 2 * inset), text_h };
}
