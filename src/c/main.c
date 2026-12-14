// Thinking of You: a heart, and under it the message the phone last sent (src/common/protocol.js).
#include <pebble.h>

#include "toy_layout.h"

// Matches MAX_BYTES in src/common/protocol.js.
#define MESSAGE_MAX 160

static Window *s_window;
static Layer *s_heart_layer;
static TextLayer *s_text_layer;
static GPath *s_body_path;
static GPoint s_body_points[TOY_HEART_BODY_POINTS];
static ToyLayout s_layout;
static char s_message[MESSAGE_MAX + 1];

// Wide screens (emery) have room for the next font size up.
static GFont message_font(ToyMessageSize size, int16_t width) {
  bool large = size == TOY_MESSAGE_SHORT;
  if (width >= 200) return fonts_get_system_font(large ? FONT_KEY_GOTHIC_28_BOLD : FONT_KEY_GOTHIC_24_BOLD);
  return fonts_get_system_font(large ? FONT_KEY_GOTHIC_24_BOLD : FONT_KEY_GOTHIC_18_BOLD);
}

static void relayout(void) {
  GRect bounds = layer_get_bounds(window_get_root_layer(s_window));
  ToyMessageSize size = toy_message_size(s_message);
  GFont font = message_font(size, bounds.size.w);
  bool round = PBL_IF_ROUND_ELSE(true, false);
  toy_layout(bounds.size.w, bounds.size.h, round, size, 0, &s_layout);
  if (size != TOY_MESSAGE_NONE) {
    // Measure the message in the width it will be drawn at, then centre the heart and the text together.
    GSize measured = graphics_text_layout_get_content_size(s_message, font,
        GRect(0, 0, s_layout.text.w, s_layout.text.h), GTextOverflowModeTrailingEllipsis, GTextAlignmentCenter);
    toy_layout(bounds.size.w, bounds.size.h, round, size, measured.h + 2, &s_layout);
  }
  for (int i = 0; i < TOY_HEART_BODY_POINTS; i++) {
    s_body_points[i] = GPoint(s_layout.body[i].x, s_layout.body[i].y);
  }
  layer_set_frame(text_layer_get_layer(s_text_layer),
                  GRect(s_layout.text.x, s_layout.text.y, s_layout.text.w, s_layout.text.h));
  text_layer_set_font(s_text_layer, font);
  text_layer_set_text(s_text_layer, s_message);
  layer_mark_dirty(s_heart_layer);
}

static void heart_update(Layer *layer, GContext *ctx) {
  graphics_context_set_fill_color(ctx, PBL_IF_COLOR_ELSE(GColorRed, GColorWhite));
  graphics_fill_circle(ctx, GPoint(s_layout.lobe_left.x, s_layout.lobe_left.y), s_layout.lobe_radius);
  graphics_fill_circle(ctx, GPoint(s_layout.lobe_right.x, s_layout.lobe_right.y), s_layout.lobe_radius);
  gpath_draw_filled(ctx, s_body_path);
}

static void inbox_received(DictionaryIterator *iter, void *context) {
  Tuple *message = dict_find(iter, MESSAGE_KEY_MESSAGE);
  if (!message || message->type != TUPLE_CSTRING) return;
  strncpy(s_message, message->value->cstring, MESSAGE_MAX);
  s_message[MESSAGE_MAX] = '\0';
  APP_LOG(APP_LOG_LEVEL_INFO, "message %d bytes", (int)strlen(s_message));
  relayout();
  light_enable_interaction();
  Tuple *vibrate = dict_find(iter, MESSAGE_KEY_VIBRATE);
  if (vibrate && vibrate->value->int32) vibes_double_pulse();
}

static void select_click(ClickRecognizerRef recognizer, void *context) {
  s_message[0] = '\0';
  relayout();
  DictionaryIterator *out;
  if (app_message_outbox_begin(&out) != APP_MSG_OK) return;
  dict_write_int32(out, MESSAGE_KEY_DISMISSED, 1);
  app_message_outbox_send();
}

static void click_config(void *context) {
  window_single_click_subscribe(BUTTON_ID_SELECT, select_click);
}

static void window_load(Window *window) {
  Layer *root = window_get_root_layer(window);
  GRect bounds = layer_get_bounds(root);

  s_heart_layer = layer_create(bounds);
  layer_set_update_proc(s_heart_layer, heart_update);
  layer_add_child(root, s_heart_layer);

  s_text_layer = text_layer_create(GRectZero);
  text_layer_set_background_color(s_text_layer, GColorClear);
  text_layer_set_text_color(s_text_layer, GColorWhite);
  text_layer_set_text_alignment(s_text_layer, GTextAlignmentCenter);
  text_layer_set_overflow_mode(s_text_layer, GTextOverflowModeTrailingEllipsis);
  layer_add_child(root, text_layer_get_layer(s_text_layer));

  // The path keeps pointing at s_body_points, which relayout() rewrites.
  s_body_path = gpath_create(&(GPathInfo){ .num_points = TOY_HEART_BODY_POINTS, .points = s_body_points });
  relayout();
}

static void window_unload(Window *window) {
  gpath_destroy(s_body_path);
  text_layer_destroy(s_text_layer);
  layer_destroy(s_heart_layer);
}

int main(void) {
  s_window = window_create();
  window_set_background_color(s_window, GColorBlack);
  window_set_click_config_provider(s_window, click_config);
  window_set_window_handlers(s_window, (WindowHandlers){ .load = window_load, .unload = window_unload });
  window_stack_push(s_window, true);

  app_message_register_inbox_received(inbox_received);
  app_message_open(dict_calc_buffer_size(2, MESSAGE_MAX + 1, sizeof(int32_t)) + 16, 64);

  app_event_loop();
  window_destroy(s_window);
}
