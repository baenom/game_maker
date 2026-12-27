#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>
#include <driver/spi_master.h>
#include <driver/gpio.h>
#include <string.h>

/*
 * Wokwi-compatible Synchronous Polling SPI ILI9341 driver for retro-go.
 * Avoids SPI DMA + ISR callbacks & LEDC fade interrupts so Wokwi ESP32
 * simulator boots cleanly without Interrupt WDT panics.
 */

static spi_device_handle_t spi_dev;
static uint16_t *wokwi_line_buf = NULL;

#define ILI9341_CMD(cmd, data...)                    \
    {                                                \
        const uint8_t c = cmd, x[] = {data};         \
        spi_send_sync(&c, 1, 0);                     \
        if (sizeof(x))                               \
            spi_send_sync(&x, sizeof(x), 1);         \
    }

static void spi_send_sync(const void *data, size_t length, uint32_t is_data)
{
    if (!data || !length)
        return;

    gpio_set_level(RG_GPIO_LCD_DC, is_data ? 1 : 0);

    const uint8_t *ptr = (const uint8_t *)data;
    size_t remaining = length;
    while (remaining > 0)
    {
        size_t chunk = remaining > 64 ? 64 : remaining;
        spi_transaction_t t;
        memset(&t, 0, sizeof(t));
        t.length = chunk * 8;
        t.tx_buffer = ptr;
        spi_device_polling_transmit(spi_dev, &t);
        ptr += chunk;
        remaining -= chunk;
    }
}

static void spi_init(void)
{
    wokwi_line_buf = rg_alloc(LCD_BUFFER_LENGTH * 2, MEM_FAST);

    const spi_bus_config_t buscfg = {
        .miso_io_num = RG_GPIO_LCD_MISO,
        .mosi_io_num = RG_GPIO_LCD_MOSI,
        .sclk_io_num = RG_GPIO_LCD_CLK,
        .quadwp_io_num = -1,
        .quadhd_io_num = -1,
        .max_transfer_sz = 64,
    };

    const spi_device_interface_config_t devcfg = {
        .clock_speed_hz = SPI_MASTER_FREQ_20M,
        .mode = 0,
        .spics_io_num = RG_GPIO_LCD_CS,
        .queue_size = 1,
        .pre_cb = NULL,
        .flags = SPI_DEVICE_NO_DUMMY,
    };

    esp_err_t ret = spi_bus_initialize(RG_SCREEN_HOST, &buscfg, SPI_DMA_DISABLED);
    RG_ASSERT(ret == ESP_OK || ret == ESP_ERR_INVALID_STATE, "spi_bus_initialize failed.");

    ret = spi_bus_add_device(RG_SCREEN_HOST, &devcfg, &spi_dev);
    RG_ASSERT(ret == ESP_OK, "spi_bus_add_device failed.");
}

static void spi_deinit(void)
{
    if (spi_bus_remove_device(spi_dev) == ESP_OK)
        spi_bus_free(RG_SCREEN_HOST);
}

static void lcd_set_backlight(float percent)
{
#if defined(RG_GPIO_LCD_BCKL)
    gpio_set_level(RG_GPIO_LCD_BCKL, percent > 0.f ? 1 : 0);
#endif
    RG_LOGI("wokwi backlight set to %d%%\n", (int)percent);
}

static void lcd_set_window(int left, int top, int width, int height)
{
    int right = left + width - 1;
    int bottom = top + height - 1;
    ILI9341_CMD(0x2A, left >> 8, left & 0xff, right >> 8, right & 0xff);
    ILI9341_CMD(0x2B, top >> 8, top & 0xff, bottom >> 8, bottom & 0xff);
    ILI9341_CMD(0x2C);
}

static inline uint16_t *lcd_get_buffer(size_t length)
{
    (void)length;
    return wokwi_line_buf;
}

static inline void lcd_send_buffer(uint16_t *buffer, size_t length)
{
    if (length > 0)
        spi_send_sync(buffer, length * sizeof(*buffer), 1);
}

static void lcd_sync(void)
{
}

static void lcd_init(void)
{
#ifdef RG_GPIO_LCD_BCKL
    gpio_set_direction(RG_GPIO_LCD_BCKL, GPIO_MODE_OUTPUT);
    gpio_set_level(RG_GPIO_LCD_BCKL, 1);
#endif

    spi_init();

    gpio_set_direction(RG_GPIO_LCD_DC, GPIO_MODE_OUTPUT);
    gpio_set_level(RG_GPIO_LCD_DC, 1);

#if defined(RG_GPIO_LCD_RST)
    gpio_set_direction(RG_GPIO_LCD_RST, GPIO_MODE_OUTPUT);
    gpio_set_level(RG_GPIO_LCD_RST, 0);
    rg_usleep(50 * 1000);
    gpio_set_level(RG_GPIO_LCD_RST, 1);
    rg_usleep(10 * 1000);
#endif

    ILI9341_CMD(0x01);
    rg_usleep(5 * 1000);
    ILI9341_CMD(0x3A, 0x55);
#ifdef RG_SCREEN_INIT
    RG_SCREEN_INIT();
#endif
    ILI9341_CMD(0x11);
    rg_usleep(10 * 1000);
    ILI9341_CMD(0x29);
}

static void lcd_deinit(void)
{
    spi_deinit();
}

const rg_display_driver_t rg_display_driver_ili9341 = {
    .name = "ili9341",
};
